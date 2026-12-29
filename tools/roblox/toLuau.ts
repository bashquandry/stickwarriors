import tsApi from '@typescript/typescript6';
import type * as Ts from '@typescript/typescript6';

const ts: typeof Ts = tsApi;
const { SyntaxKind: K, SymbolFlags, TypeFlags } = ts;

/** Words Luau keeps for itself, `self` for `this`, and globals the output uses. */
const TAKEN = new Set(
  ('and break do else elseif end false for function if in local nil not or repeat return then true until while ' +
    'math table string error require setmetatable').split(' '),
);
const LUAU_KEYWORDS = new Set(
  'and break do else elseif end false for function if in local nil not or repeat return then true until while'.split(' '),
);

export const pascal = (name: string): string => name[0].toUpperCase() + name.slice(1);

const safeName = (name: string): string =>
  name === 'self' ? 'me' : TAKEN.has(name) ? `${name}_` : name;

const indent = (text: string): string => text.replace(/^(?=.)/gm, '\t');

/** Turns one into a position counted from 1. */
function plusOne(index: string): string {
  return /^\d+$/.test(index) ? String(Number(index) + 1) : `${index} + 1`;
}

/**
 * Translates one TypeScript file to Luau. It handles what the fight rules use and stops with an
 * error on anything else, so new code can't come out quietly wrong.
 */
export function toLuau(
  source: Ts.SourceFile,
  checker: Ts.TypeChecker,
  requirePath: (specifier: string) => string,
): string {
  /** Statements the expression being translated needs to run first. Null where that isn't possible. */
  let before: string[] | null = null;
  let copies = 0;
  let usesLists = false;

  function fail(node: Ts.Node, why: string): never {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
    throw new Error(`${source.fileName}:${line + 1}: ${why}: ${node.getText(source).slice(0, 90)}`);
  }

  const lists = (name: string): string => {
    usesLists = true;
    return `Lists.${name}`;
  };

  function runFirst(node: Ts.Node, statement: string): void {
    if (before === null) {
      fail(node, 'this needs a statement of its own, but only runs some of the time');
    }
    before.push(statement);
  }

  /** Translates something that may not run, so nothing in it can be moved ahead. */
  function maybe<T>(translate: () => T): T {
    const saved = before;
    before = null;
    const result = translate();
    before = saved;
    return result;
  }

  // ---- Types ----

  const typeOf = (node: Ts.Node): Ts.Type => checker.getTypeAtLocation(node);
  const solid = (node: Ts.Node): Ts.Type => checker.getNonNullableType(typeOf(node));
  const parts = (type: Ts.Type): readonly Ts.Type[] => (type.isUnion() ? type.types : [type]);
  const isList = (node: Ts.Node): boolean =>
    parts(solid(node)).every((t) => checker.isArrayType(t) || checker.isTupleType(t));
  const isNamed = (node: Ts.Node, name: RegExp): boolean =>
    name.test(solid(node).getSymbol()?.name ?? '');
  const isText = (node: Ts.Node): boolean =>
    parts(solid(node)).every((t) => (t.flags & TypeFlags.StringLike) !== 0);
  const mayBeFalse = (node: Ts.Node): boolean =>
    parts(typeOf(node)).some((t) => (t.flags & (TypeFlags.BooleanLike | TypeFlags.Any | TypeFlags.Unknown)) !== 0);

  /** 0 and '' count as false in TypeScript but as true in Luau. */
  function checkTruth(node: Ts.Expression): void {
    for (const t of parts(typeOf(node))) {
      const isSafeLiteral = (t.isStringLiteral() || t.isNumberLiteral()) && Boolean(t.value);
      const isTemplate = (t.flags & TypeFlags.TemplateLiteral) !== 0;
      const risky = TypeFlags.StringLike | TypeFlags.NumberLike | TypeFlags.Any | TypeFlags.Unknown;
      if (t.flags & risky && !isSafeLiteral && !isTemplate) {
        fail(node, '0 or an empty string might be tested as true or false');
      }
    }
  }

  const propertyFlags = (symbol: Ts.Symbol | undefined): number => symbol?.flags ?? 0;

  // ---- Comments ----

  function commentLines(ranges: readonly Ts.CommentRange[] | undefined): string {
    return (ranges ?? [])
      .flatMap(({ pos, end, kind }) => {
        const text = source.text.slice(pos, end);
        if (kind === K.SingleLineCommentTrivia) {
          return [text.slice(2).trim()];
        }
        return text
          .slice(2, -2)
          .split('\n')
          .map((line) => line.replace(/^\s*\*+ ?/, '').trimEnd())
          .filter((line, i, all) => line.trim() !== '' || (i > 0 && i < all.length - 1));
      })
      .map((line) => `-- ${line.trim().replace(/\b(null|undefined)\b/g, 'nil')}`.trimEnd() + '\n')
      .join('');
  }

  const commentsAbove = (node: Ts.Node): string =>
    commentLines(ts.getLeadingCommentRanges(source.text, node.getFullStart()));

  const hasBlankLineAbove = (node: Ts.Node): boolean =>
    /\n\s*\n/.test(source.text.slice(node.getFullStart(), node.getStart(source)));

  // ---- Expressions ----

  /** Parenthesized when it sits next to an operator or is indexed. */
  function whole(node: Ts.Node, text: string): string {
    const { parent } = node;
    const isLoose =
      ts.isBinaryExpression(parent) ||
      ts.isPrefixUnaryExpression(parent) ||
      ((ts.isPropertyAccessExpression(parent) || ts.isElementAccessExpression(parent) || ts.isCallExpression(parent)) &&
        parent.expression === node);
    return isLoose ? `(${text})` : text;
  }

  /** A comparison the original didn't have. Luau reads `not a == b` as `(not a) == b`. */
  function comparison(node: Ts.Node, text: string): string {
    const { parent } = node;
    const isLogic =
      ts.isBinaryExpression(parent) &&
      [K.AmpersandAmpersandToken, K.BarBarToken, K.EqualsToken].includes(parent.operatorToken.kind);
    return isLogic ? text : whole(node, text);
  }

  function strip(node: Ts.Expression): Ts.Expression {
    return ts.isParenthesizedExpression(node) ||
      ts.isAsExpression(node) ||
      ts.isNonNullExpression(node) ||
      ts.isSatisfiesExpression(node)
      ? strip(node.expression)
      : node;
  }

  /** Something that can be followed by a dot. */
  function base(node: Ts.Expression): string {
    const text = expr(node);
    const inner = strip(node);
    const isPlain =
      ts.isIdentifier(inner) || ts.isPropertyAccessExpression(inner) || ts.isElementAccessExpression(inner) ||
      ts.isCallExpression(inner) || inner.kind === K.ThisKeyword;
    return (isPlain && !/ (or|and|~=|==|-) /.test(text)) || /^\(.*\)$/s.test(text) ? text : `(${text})`;
  }

  /** The object a `?.` or `.` reads from. */
  function target(node: Ts.PropertyAccessExpression | Ts.ElementAccessExpression): string {
    if (!node.questionDotToken && ts.isOptionalChain(node)) {
      fail(node, 'write ?. at every step of the chain');
    }
    return node.questionDotToken ? `(${expr(node.expression)} or ${lists('NONE')})` : base(node.expression);
  }

  const member = (name: string): string => (LUAU_KEYWORDS.has(name) ? `["${name}"]` : `.${name}`);
  const methodName = (name: string): string => (LUAU_KEYWORDS.has(name) ? `${name}_` : name);
  const key = (name: string): string =>
    /^[A-Za-z_]\w*$/.test(name) && !LUAU_KEYWORDS.has(name) ? name : `["${name}"]`;

  function keyText(name: Ts.PropertyName): string {
    if (ts.isIdentifier(name) || ts.isStringLiteral(name)) {
      return name.text;
    }
    return fail(name, 'unsupported property name');
  }

  function expr(node: Ts.Expression): string {
    if (ts.isIdentifier(node)) {
      if (node.text === 'undefined') return 'nil';
      if (node.text === 'Infinity') return 'math.huge';
      return safeName(node.text);
    }
    if (ts.isNumericLiteral(node)) return node.getText(source);
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return JSON.stringify(node.text);
    if (ts.isTemplateExpression(node)) return template(node);
    if (ts.isParenthesizedExpression(node)) {
      const inner = expr(node.expression);
      return /^(\([^()]*\)|\w+)$/s.test(inner) ? inner : `(${inner})`;
    }
    if (ts.isAsExpression(node) || ts.isNonNullExpression(node) || ts.isSatisfiesExpression(node)) {
      return expr(node.expression);
    }
    if (ts.isPropertyAccessExpression(node)) return property(node);
    if (ts.isElementAccessExpression(node)) return element(node);
    if (ts.isCallExpression(node)) return call(node);
    if (ts.isNewExpression(node)) return construct(node);
    if (ts.isArrowFunction(node)) return `function${functionRest(node)}`;
    if (ts.isObjectLiteralExpression(node)) return object(node);
    if (ts.isArrayLiteralExpression(node)) return array(node);
    if (ts.isBinaryExpression(node)) return binary(node);
    if (ts.isPrefixUnaryExpression(node)) return prefix(node);
    if (ts.isPostfixUnaryExpression(node)) {
      const name = `current${++copies}`;
      const operand = expr(node.operand);
      runFirst(node, `local ${name} = ${operand}\n${operand} ${node.operator === K.PlusPlusToken ? '+' : '-'}= 1`);
      return name;
    }
    if (ts.isConditionalExpression(node)) return whole(node, conditional(node));
    switch (node.kind) {
      case K.ThisKeyword:
        return 'self';
      case K.NullKeyword:
        return 'nil';
      case K.TrueKeyword:
        return 'true';
      case K.FalseKeyword:
        return 'false';
    }
    return fail(node, 'unsupported expression');
  }

  function template(node: Ts.TemplateExpression): string {
    const plain = (text: string): string => text.replace(/[\\`{]/g, '\\$&').replace(/\n/g, '\\n');
    return (
      '`' +
      plain(node.head.text) +
      node.templateSpans.map((span) => `{${expr(span.expression)}}${plain(span.literal.text)}`).join('') +
      '`'
    );
  }

  function condition(node: Ts.Expression): string {
    checkTruth(node);
    return expr(node);
  }

  function conditional(node: Ts.ConditionalExpression): string {
    const isSplit = node.getText(source).includes('\n');
    const gap = isSplit ? '\n' : ' ';
    const result = [`if ${condition(node.condition)}`, `then ${maybe(() => expr(node.whenTrue))}`];
    const other = strip(node.whenFalse);
    const last = maybe(() => (ts.isConditionalExpression(other) ? `else${conditional(other)}` : `else ${expr(other)}`));
    return result.join(isSplit ? '\n\t' : ' ') + (isSplit ? '\n\t' : gap) + last;
  }

  function property(node: Ts.PropertyAccessExpression): string {
    const name = node.name.text;
    if (ts.isIdentifier(node.expression)) {
      if (node.expression.text === 'Math') {
        if (name === 'PI') return 'math.pi';
        if (name === 'round') return lists('round');
        if (['random', 'abs', 'min', 'max', 'floor', 'ceil', 'sign', 'sin'].includes(name)) return `math.${name}`;
        fail(node, 'unsupported Math function');
      }
      if (node.expression.text === 'Number' && name === 'NaN') return '(0 / 0)';
    }
    if (name === 'length' && (isList(node.expression) || isText(node.expression))) {
      return node.questionDotToken
        ? `(${expr(node.expression)} and #${expr(node.expression)})`
        : `#${base(node.expression)}`;
    }
    if (name === 'size' && isNamed(node.expression, /^(Readonly)?Set$/)) return `#${base(node.expression)}`;
    const flags = propertyFlags(checker.getSymbolAtLocation(node.name));
    if (flags & SymbolFlags.GetAccessor) {
      return `${node.questionDotToken ? fail(node, 'optional getter') : base(node.expression)}:${methodName(name)}()`;
    }
    if (flags & SymbolFlags.Method) fail(node, 'a method used without calling it');
    return target(node) + member(name);
  }

  function element(node: Ts.ElementAccessExpression): string {
    const index = expr(node.argumentExpression);
    if (isList(node.expression)) {
      const call = strip(node.expression);
      if (index === '0' && ts.isCallExpression(call) && isSpliceOfOne(call)) return expr(call);
      return `${target(node)}[${plusOne(index)}]`;
    }
    if (!isText(node.argumentExpression)) fail(node, 'unsupported index');
    return `${target(node)}[${index}]`;
  }

  function prefix(node: Ts.PrefixUnaryExpression): string {
    if (node.operator === K.ExclamationToken) return `not ${condition(node.operand)}`;
    if (node.operator === K.MinusToken) return `-${expr(node.operand)}`;
    return fail(node, 'unsupported operator');
  }

  function binary(node: Ts.BinaryExpression): string {
    const operator = node.operatorToken.kind;
    if (operator === K.InKeyword) {
      const { left } = node;
      return ts.isStringLiteral(left) ? comparison(node, `${base(node.right)}${member(left.text)} ~= nil`) : fail(node, 'unsupported in');
    }
    if (operator >= K.FirstAssignment && operator <= K.LastAssignment) {
      runFirst(node, assignment(node));
      return expr(node.left);
    }
    const isSplit = source.text.slice(node.left.end, node.right.getStart(source)).includes('\n');
    const join = (symbol: string, right: string): string =>
      `${expr(node.left)}${isSplit ? '\n\t' : ' '}${symbol} ${right}`;
    const isComparison = (n: Ts.Expression): boolean =>
      ts.isBinaryExpression(n) &&
      [K.EqualsEqualsEqualsToken, K.ExclamationEqualsEqualsToken, K.LessThanToken, K.LessThanEqualsToken,
        K.GreaterThanToken, K.GreaterThanEqualsToken].includes(n.operatorToken.kind);

    switch (operator) {
      case K.AmpersandAmpersandToken:
        checkTruth(node.left);
        return join('and', maybe(() => expr(node.right)));
      case K.BarBarToken:
        checkTruth(node.left);
        return join('or', maybe(() => expr(node.right)));
      case K.QuestionQuestionToken: {
        const right = maybe(() => expr(node.right));
        const left = expr(node.left);
        if (right === 'nil') return left;
        return mayBeFalse(node.left) && right !== 'false'
          ? whole(node, `if ${left} ~= nil then ${left} else ${right}`)
          : join('or', right);
      }
      case K.PlusToken: {
        if (isText(node.left) || isText(node.right)) return join('..', expr(node.right));
        return join('+', expr(node.right));
      }
    }
    const symbol = new Map<Ts.SyntaxKind, string>([
      [K.EqualsEqualsEqualsToken, '=='],
      [K.ExclamationEqualsEqualsToken, '~='],
      [K.LessThanToken, '<'],
      [K.LessThanEqualsToken, '<='],
      [K.GreaterThanToken, '>'],
      [K.GreaterThanEqualsToken, '>='],
      [K.MinusToken, '-'],
      [K.AsteriskToken, '*'],
      [K.SlashToken, '/'],
      [K.PercentToken, '%'],
    ]).get(operator);
    if (!symbol) fail(node, 'unsupported operator');
    if (isComparison(node) && (isComparison(node.left) || isComparison(node.right))) {
      fail(node, 'add parentheses');
    }
    return join(symbol, expr(node.right));
  }

  function spreadsOnly(node: Ts.ArrayLiteralExpression): boolean {
    return node.elements.every((e) => ts.isSpreadElement(e));
  }

  function array(node: Ts.ArrayLiteralExpression): string {
    if (node.elements.some((e) => ts.isSpreadElement(e))) {
      if (!spreadsOnly(node)) fail(node, 'unsupported mix of spread and items');
      const items = node.elements.map((e) => (e as Ts.SpreadElement).expression);
      if (items.length > 1) return `${lists('concat')}(${items.map(expr).join(', ')})`;
      const only = strip(items[0]);
      if (ts.isNewExpression(only) && only.expression.getText(source) === 'Set') return expr(only);
      if (ts.isCallExpression(only) && ts.isPropertyAccessExpression(only.expression) &&
        only.expression.name.text === 'keys' && isNamed(only.expression.expression, /^(Readonly)?Map$/)) {
        return `${lists('keys')}(${expr(only.expression.expression)})`;
      }
      if (!isList(only)) fail(node, 'unsupported spread');
      return `table.clone(${expr(only)})`;
    }
    return braces(node, node.elements.map((e) => commentsAbove(e) + expr(e)));
  }

  function braces(node: Ts.Node, items: string[]): string {
    if (items.length === 0) return '{}';
    return node.getText(source).includes('\n')
      ? `{\n${indent(items.map((item) => `${item},\n`).join(''))}}`
      : `{ ${items.join(', ')} }`;
  }

  function propertyValue(node: Ts.ObjectLiteralElementLike): [string, string] {
    if (ts.isShorthandPropertyAssignment(node)) return [node.name.text, safeName(node.name.text)];
    if (ts.isPropertyAssignment(node)) return [keyText(node.name), expr(node.initializer)];
    return fail(node, 'unsupported property');
  }

  function object(node: Ts.ObjectLiteralExpression): string {
    const [first, ...rest] = node.properties;
    if (!node.properties.some(ts.isSpreadAssignment)) {
      return braces(node, node.properties.map((p) => {
        const [name, value] = propertyValue(p);
        return `${commentsAbove(p)}${key(name)} = ${value}`;
      }));
    }
    if (!ts.isSpreadAssignment(first)) fail(node, 'put the spread first');
    const start = `table.clone(${expr(first.expression)})`;
    if (rest.length === 0) return start;
    // Set one by one, because a field set to nil must replace the copied one
    const name = `copy${++copies}`;
    runFirst(node, `local ${name} = ${start}`);
    for (const p of rest) {
      if (ts.isSpreadAssignment(p)) {
        runFirst(p, `for key, value in ${expr(p.expression)} do\n\t${name}[key] = value\nend`);
      } else {
        const [field, value] = propertyValue(p);
        runFirst(p, `${name}${member(field)} = ${value}`);
      }
    }
    return name;
  }

  function construct(node: Ts.NewExpression): string {
    const name = node.expression.getText(source);
    const args = node.arguments ?? ts.factory.createNodeArray();
    if (name === 'Map' && args.length === 0) return '{}';
    if (name === 'Set' && args.length === 1) return `${lists('unique')}(${expr(args[0])})`;
    if (['Map', 'Set', 'Error'].includes(name)) fail(node, 'unsupported new');
    return `${safeName(name)}.new(${args.map(expr).join(', ')})`;
  }

  function isSpliceOfOne(node: Ts.CallExpression): boolean {
    return (
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === 'splice' &&
      node.arguments.length === 2 &&
      node.arguments[1].getText(source) === '1'
    );
  }

  function call(node: Ts.CallExpression): string {
    const callee = strip(node.expression);
    const args = node.arguments;
    const text = callee.getText(source);
    if (text === 'Boolean') {
      const type = typeOf(args[0]);
      const isFlag = parts(checker.getNonNullableType(type)).every((t) => t.flags & TypeFlags.BooleanLike);
      if (!isFlag) checkTruth(args[0]);
      return comparison(node, `${expr(args[0])} ${isFlag ? '== true' : '~= nil'}`);
    }
    if (text === 'Number.isNaN') return comparison(node, `${expr(args[0])} ~= ${expr(args[0])}`);
    if (!ts.isPropertyAccessExpression(callee)) {
      if (node.questionDotToken) fail(node, 'unsupported optional call');
      return `${base(callee)}(${args.map(expr).join(', ')})`;
    }

    const name = callee.name.text;
    const owner = callee.expression;
    // `Array(n).fill(x)` makes a list
    const maker = strip(owner);
    if (name === 'fill' && ts.isCallExpression(maker) && maker.expression.getText(source) === 'Array') {
      return `table.create(${expr(maker.arguments[0])}, ${expr(args[0])})`;
    }
    if (isList(owner) && !ts.isIdentifier(owner) || (ts.isIdentifier(owner) && owner.text !== 'Math' && isList(owner))) {
      return listCall(node, callee, name);
    }
    if (isNamed(owner, /^(Readonly)?Map$/)) {
      const map = base(owner);
      if (name === 'get') return `${map}[${expr(args[0])}]`;
      if (name === 'has') return comparison(node, `${map}[${expr(args[0])}] ~= nil`);
      fail(node, 'unsupported here');
    }
    if (isText(owner)) {
      if (name === 'toUpperCase') return `string.upper(${expr(owner)})`;
      fail(node, 'unsupported text function');
    }
    const flags = propertyFlags(checker.getSymbolAtLocation(callee.name));
    const list = args.map(expr).join(', ');
    if (flags & SymbolFlags.Method && owner.getText(source) !== 'Math') {
      if (callee.questionDotToken) fail(node, 'an optional call only works as a statement');
      return `${base(owner)}:${methodName(name)}(${list})`;
    }
    // property() rejects methods, and Math functions count as methods, but it handles Math first
    return `${property(callee)}(${list})`;
  }

  function listCall(node: Ts.CallExpression, callee: Ts.PropertyAccessExpression, name: string): string {
    const args = node.arguments;
    const owner = callee.questionDotToken
      ? `${expr(callee.expression)} or ${lists('NONE')}`
      : expr(callee.expression);
    const inner = strip(callee.expression);
    if (callee.questionDotToken && name !== 'includes') fail(node, 'unsupported optional call');
    switch (name) {
      case 'includes':
        return comparison(node, `table.find(${owner}, ${expr(args[0])}) ~= nil`);
      case 'indexOf':
        return whole(node, `(table.find(${owner}, ${expr(args[0])}) or 0) - 1`);
      case 'findIndex':
        return whole(node, `(${lists(name)}(${owner}, ${expr(args[0])}) or 0) - 1`);
      case 'filter': {
        // A list can't hold nil, so dropping the empty results has to happen while making it
        const isNullCheck = /^\((\w+)\) => \1 !== null$/.test(args[0].getText(source));
        if (isNullCheck) {
          return ts.isCallExpression(inner) && ts.isPropertyAccessExpression(inner.expression) &&
            inner.expression.name.text === 'map'
            ? `${lists('mapSome')}(${expr(inner.expression.expression)}, ${expr(inner.arguments[0])})`
            : fail(node, 'only works straight after map');
        }
        return `${lists('filter')}(${owner}, ${expr(args[0])})`;
      }
      case 'map':
      case 'find':
      case 'some':
      case 'sort':
        return `${lists(name)}(${owner}, ${expr(args[0])})`;
      case 'reduce':
        return `${lists(name)}(${owner}, ${args.map(expr).filter((a) => a !== 'nil').join(', ')})`;
      case 'toReversed':
        return `${lists('reversed')}(${owner})`;
      case 'join':
        return `table.concat(${owner}, ${expr(args[0])})`;
      case 'shift':
        return `table.remove(${owner}, 1)`;
      case 'splice':
        if (isSpliceOfOne(node)) {
          const index = expr(args[0]);
          const found = index.match(/^\((table\.find\(.*\)) or 0\) - 1$/);
          return `table.remove(${owner}, ${found ? found[1] : plusOne(index)})`;
        }
    }
    return fail(node, 'unsupported list function');
  }

  // ---- Functions ----

  /** Splits a pattern such as `{ a, b: c = 1 }` or `[a, ...rest]` into locals. */
  function unpack(pattern: Ts.BindingPattern, from: string): string {
    if (ts.isObjectBindingPattern(pattern)) {
      const { parent } = pattern;
      // The pattern's own type has forgotten which fields are getters
      const type = typeOf(ts.isVariableDeclaration(parent) && parent.initializer ? parent.initializer : parent);
      const names: string[] = [];
      const values: string[] = [];
      let defaults = '';
      for (const e of pattern.elements) {
        if (!ts.isIdentifier(e.name) || e.dotDotDotToken) fail(e, 'unsupported pattern');
        const field = e.propertyName ? keyText(e.propertyName) : e.name.text;
        const name = safeName(e.name.text);
        const flags = propertyFlags(checker.getPropertyOfType(checker.getNonNullableType(type), field));
        names.push(name);
        values.push(flags & SymbolFlags.GetAccessor ? `${from}:${field}()` : `${from}${member(field)}`);
        if (e.initializer) defaults += defaultValue(name, e.initializer);
      }
      return `local ${names.join(', ')} = ${values.join(', ')}\n${defaults}`;
    }
    return pattern.elements
      .map((e, i) => {
        if (ts.isOmittedExpression(e)) return '';
        if (!ts.isIdentifier(e.name) || e.initializer) return fail(e, 'unsupported pattern');
        const name = safeName(e.name.text);
        return e.dotDotDotToken
          ? `local ${name} = table.move(${from}, ${i + 1}, #${from}, 1, {})\n`
          : `local ${name} = ${from}[${i + 1}]\n`;
      })
      .join('');
  }

  const defaultValue = (name: string, value: Ts.Expression): string =>
    `if ${name} == nil then\n\t${name} = ${maybe(() => expr(value))}\nend\n`;

  function parameters(node: Ts.SignatureDeclaration): { names: string; setup: string } {
    let setup = '';
    const names = node.parameters.map((p, i) => {
      if (p.dotDotDotToken) fail(p, 'unsupported parameter');
      if (ts.isIdentifier(p.name)) {
        const name = safeName(p.name.text);
        if (p.initializer) setup += defaultValue(name, p.initializer);
        return name;
      }
      const name = node.parameters.length > 1 ? `item${i + 1}` : 'item';
      setup += unpack(p.name, name);
      return name;
    });
    return { names: names.join(', '), setup };
  }

  /** Everything after the word `function`. */
  function functionRest(node: Ts.ArrowFunction | Ts.FunctionDeclaration | Ts.MethodDeclaration | Ts.AccessorDeclaration): string {
    const { names, setup } = parameters(node);
    const body = node.body ?? fail(node, 'missing body');
    if (ts.isBlock(body)) {
      return `(${names})\n${indent(setup + block(body.statements))}end`;
    }
    // What a callback gives back doesn't matter when its caller expects nothing
    const wanted = ts.isArrowFunction(node) ? checker.getContextualType(node)?.getCallSignatures()[0] : undefined;
    const signature = wanted ?? checker.getSignatureFromDeclaration(node);
    const isStatement = ((signature?.getReturnType().flags ?? 0) & TypeFlags.Void) !== 0;
    const lines = setup + withBefore(() => (isStatement ? effect(body) : `return ${expr(body)}`));
    return lines.trim().includes('\n') || lines.length > 70
      ? `(${names})\n${indent(lines)}end`
      : `(${names}) ${lines.trim()} end`;
  }

  // ---- Statements ----

  function withBefore(translate: () => string): string {
    const saved = before;
    before = [];
    const text = translate();
    const lines = [...before, text];
    before = saved;
    return lines.filter((line) => line !== '').map((line) => line.trimEnd() + '\n').join('');
  }

  function block(statements: readonly Ts.Statement[]): string {
    return statements
      .map((s, i) => (i > 0 && hasBlankLineAbove(s) ? '\n' : '') + commentsAbove(s) + statement(s))
      .join('');
  }

  const bodyOf = (node: Ts.Statement): string => indent(ts.isBlock(node) ? block(node.statements) : statement(node));

  function assignment(node: Ts.BinaryExpression): string {
    const left = expr(node.left);
    switch (node.operatorToken.kind) {
      case K.EqualsToken:
        return `${left} = ${expr(node.right)}`;
      case K.PlusEqualsToken:
        return `${left} ${isText(node.left) ? '..=' : '+='} ${expr(node.right)}`;
      case K.MinusEqualsToken:
        return `${left} -= ${expr(node.right)}`;
      case K.AsteriskEqualsToken:
        return `${left} *= ${expr(node.right)}`;
      case K.BarBarEqualsToken:
        checkTruth(node.left);
        return `${left} = ${left} or ${maybe(() => whole(node.right, expr(node.right)))}`;
    }
    return fail(node, 'unsupported assignment');
  }

  /** An expression run only for what it does. */
  function effect(node: Ts.Expression): string {
    if (ts.isBinaryExpression(node) && node.operatorToken.kind >= K.FirstAssignment && node.operatorToken.kind <= K.LastAssignment) {
      return assignment(node);
    }
    if (ts.isPostfixUnaryExpression(node) || (ts.isPrefixUnaryExpression(node) && node.operator !== K.ExclamationToken)) {
      return `${expr(node.operand)} ${node.operator === K.PlusPlusToken ? '+=' : '-='} 1`;
    }
    if (!ts.isCallExpression(node)) fail(node, 'unsupported statement');
    const callee = node.expression;
    if (!ts.isPropertyAccessExpression(callee)) return expr(node);
    const name = callee.name.text;
    const args = node.arguments;
    if (isNamed(callee.expression, /^Map$/)) {
      const map = base(callee.expression);
      if (name === 'set') return `${map}[${expr(args[0])}] = ${expr(args[1])}`;
      if (name === 'delete') return `${map}[${expr(args[0])}] = nil`;
      if (name === 'clear') return `table.clear(${map})`;
    }
    if (isList(callee.expression)) {
      const list = expr(callee.expression);
      if (name === 'push' && args.length === 1 && !ts.isSpreadElement(args[0])) return `table.insert(${list}, ${expr(args[0])})`;
      if (name === 'splice' && args.length === 3 && args[1].getText(source) === '0') {
        return `table.insert(${list}, ${plusOne(expr(args[0]))}, ${expr(args[2])})`;
      }
      if (name === 'forEach' && ts.isArrowFunction(args[0])) return forEach(list, args[0]);
    }
    if (callee.questionDotToken) {
      const owner = expr(callee.expression);
      const list = maybe(() => args.map(expr).join(', '));
      return `if ${owner} then\n\t${owner}:${methodName(name)}(${list})\nend`;
    }
    return expr(node);
  }

  function forEach(list: string, visit: Ts.ArrowFunction): string {
    if (/\breturn\b/.test(visit.body.getText(source))) fail(visit, 'use for...of to stop early');
    const [item, index] = visit.parameters;
    const { names, setup } = parameters(visit);
    const itemName = names.split(', ')[0];
    const indexName = index ? names.split(', ')[1] : '_';
    if (!item) fail(visit, 'unsupported forEach');
    const start = index ? `${indexName} -= 1 -- counted from 0\n` : '';
    const body = ts.isBlock(visit.body) ? block(visit.body.statements) : withBefore(() => effect(visit.body as Ts.Expression));
    return `for ${indexName}, ${itemName} in ${list} do\n${indent(start + setup + body)}end`;
  }

  function declarations(list: Ts.VariableDeclarationList, isDeclared: (name: string) => boolean): string {
    return list.declarations
      .map((d) =>
        withBefore(() => {
          if (!ts.isIdentifier(d.name)) {
            const value = expr(d.initializer!);
            const isSingle = d.name.elements.length === 1 && ts.isObjectBindingPattern(d.name);
            if (/^\w+$/.test(value) || (isSingle && /^[\w.:]+(\(\))?$/.test(value))) return unpack(d.name, value);
            const name = `source${++copies}`;
            return `local ${name} = ${value}\n${unpack(d.name, name)}`;
          }
          const name = safeName(d.name.text);
          const local = isDeclared(name) ? '' : 'local ';
          if (!d.initializer) return `${local}${name}`;
          const start = strip(d.initializer);
          // A named function can call itself
          if (ts.isArrowFunction(start) && local) return `local function ${name}${functionRest(start)}`;
          const value = expr(d.initializer);
          // Without this, Studio takes it to be nil for good
          return `${local}${name} = ${value === 'nil' ? 'nil :: any' : value}`;
        }),
      )
      .join('');
  }

  /** The bound of `i < end`, when a loop simply counts up to it. */
  function countingLoop(node: Ts.ForStatement): string {
    const { initializer: init, condition: test, incrementor: step } = node;
    if (
      !init || !ts.isVariableDeclarationList(init) || init.declarations.length !== 1 ||
      !test || !ts.isBinaryExpression(test) || test.operatorToken.kind !== K.LessThanToken ||
      !step || !ts.isPostfixUnaryExpression(step) || step.operator !== K.PlusPlusToken
    ) {
      return fail(node, 'unsupported loop');
    }
    const [variable] = init.declarations;
    return `for ${expr(variable.name as Ts.Identifier)} = ${expr(variable.initializer!)}, ${expr(test.right)} - 1 do\n${bodyOf(node.statement)}end\n`;
  }

  function ifStatement(node: Ts.IfStatement): string {
    const test = maybe(() => condition(node.expression));
    const start = test.includes('\n') ? `if\n${indent(test)}\nthen\n` : `if ${test} then\n`;
    let text = start + bodyOf(node.thenStatement);
    if (!node.elseStatement) return `${text}end\n`;
    text += ts.isIfStatement(node.elseStatement)
      ? `else${ifStatement(node.elseStatement)}`
      : `else\n${bodyOf(node.elseStatement)}end\n`;
    return text;
  }

  function switchStatement(node: Ts.SwitchStatement): string {
    const subject = expr(node.expression);
    if (!/^[\w.]+$/.test(subject)) fail(node.expression, 'switch on something simpler');
    let text = '';
    let labels: string[] = [];
    node.caseBlock.clauses.forEach((clause, i, all) => {
      if (ts.isDefaultClause(clause)) fail(clause, 'unsupported default');
      labels.push(`${subject} == ${expr(clause.expression)}`);
      if (clause.statements.length === 0) return;
      const [only] = clause.statements;
      let body = [...(clause.statements.length === 1 && ts.isBlock(only) ? only.statements : clause.statements)];
      const last = body.at(-1)!;
      if (ts.isBreakStatement(last)) body = body.slice(0, -1);
      else if (!ts.isReturnStatement(last) && i < all.length - 1) fail(clause, 'falls through');
      for (const s of body) rejectBreak(s);
      if (body.length > 0) {
        text += `${text ? 'else' : ''}if ${labels.join(' or ')} then\n${indent(block(body))}`;
      }
      labels = [];
    });
    return `${text}end\n`;
  }

  function rejectBreak(node: Ts.Node): void {
    if (ts.isBreakStatement(node)) fail(node, 'break in the middle of a case');
    ts.forEachChild(node, rejectBreak);
  }

  function statement(node: Ts.Statement, isDeclared: (name: string) => boolean = () => false): string {
    if (ts.isVariableStatement(node)) return declarations(node.declarationList, isDeclared);
    if (ts.isExpressionStatement(node)) return withBefore(() => effect(node.expression));
    if (ts.isIfStatement(node)) return ifStatement(node);
    if (ts.isReturnStatement(node)) {
      const value = node.expression;
      return withBefore(() => (value ? `return ${expr(value)}` : 'return'));
    }
    if (ts.isForStatement(node)) return maybe(() => countingLoop(node));
    if (ts.isForOfStatement(node)) {
      const list = expr(node.expression);
      if (!isList(node.expression)) fail(node, 'loop over a list');
      const [{ name }] = (node.initializer as Ts.VariableDeclarationList).declarations;
      const item = ts.isIdentifier(name) ? safeName(name.text) : 'item';
      const setup = ts.isIdentifier(name) ? '' : indent(unpack(name, item));
      return `for _, ${item} in ${list} do\n${setup}${bodyOf(node.statement)}end\n`;
    }
    if (ts.isWhileStatement(node)) {
      return `while ${maybe(() => condition(node.expression))} do\n${bodyOf(node.statement)}end\n`;
    }
    if (ts.isSwitchStatement(node)) return switchStatement(node);
    if (ts.isBreakStatement(node)) return 'break\n';
    if (ts.isContinueStatement(node)) return 'continue\n';
    if (ts.isThrowStatement(node) && ts.isNewExpression(node.expression)) {
      return `error(${expr(node.expression.arguments![0])})\n`;
    }
    if (ts.isFunctionDeclaration(node)) {
      const name = safeName(node.name!.text);
      return `${isDeclared(name) ? '' : 'local '}function ${name}${functionRest(node)}\n`;
    }
    if (ts.isClassDeclaration(node)) return classDeclaration(node);
    return fail(node, 'unsupported statement');
  }

  function classDeclaration(node: Ts.ClassDeclaration): string {
    const name = node.name!.text;
    if (node.heritageClauses) fail(node, 'unsupported inheritance');
    const maker = node.members.find(ts.isConstructorDeclaration);
    const { names, setup } = maker ? parameters(maker) : { names: '', setup: '' };
    let fields = '';
    let methods = '';
    for (const m of node.members) {
      const comments = commentsAbove(m);
      if (ts.isPropertyDeclaration(m)) {
        if (m.modifiers?.some((x) => x.kind === K.StaticKeyword)) fail(m, 'unsupported static');
        const { initializer } = m;
        if (initializer) {
          fields += comments + withBefore(() => `self${member(keyText(m.name))} = ${expr(initializer)}`);
        }
      } else if (ts.isMethodDeclaration(m) || ts.isGetAccessorDeclaration(m)) {
        methods += `\n${comments}function ${name}:${methodName(keyText(m.name as Ts.PropertyName))}${functionRest(m)}\n`;
      } else if (!ts.isConstructorDeclaration(m)) {
        fail(m, 'unsupported member');
      }
    }
    const body = `local self = setmetatable({}, ${name})\n${setup}${fields}${maker ? block(maker.body!.statements) : ''}return self\n`;
    return (
      `local ${name} = {}\n${name}.__index = ${name}\n\n` +
      (maker ? commentsAbove(maker) : '') +
      `function ${name}.new(${names})\n${indent(body)}end\n${methods}`
    );
  }

  // ---- The file ----

  function imports(node: Ts.ImportDeclaration): string {
    const clause = node.importClause;
    const named = clause?.namedBindings;
    if (!clause || clause.isTypeOnly) return '';
    if (!named || !ts.isNamedImports(named)) fail(node, 'unsupported import');
    const used = named.elements.filter((e) => !e.isTypeOnly);
    if (used.length === 0) return '';
    const path = requirePath((node.moduleSpecifier as Ts.StringLiteral).text);
    const module = `${path.split('/').at(-1)}Module`;
    return (
      `local ${module} = require("${path}")\n` +
      used.map((e) => `local ${safeName(e.name.text)} = ${module}.${(e.propertyName ?? e.name).text}\n`).join('')
    );
  }

  const isExported = (node: Ts.Statement): boolean =>
    ts.canHaveModifiers(node) && (ts.getModifiers(node) ?? []).some((m) => m.kind === K.ExportKeyword);

  function namesIn(node: Ts.Statement): Ts.Identifier[] {
    if (ts.isVariableStatement(node)) {
      return node.declarationList.declarations.map(({ name }) => (ts.isIdentifier(name) ? name : fail(name, 'unsupported pattern')));
    }
    return (ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)) && node.name ? [node.name] : [];
  }

  /** Whether anything above a name's own statement mentions it. Luau needs those declared first. */
  function isUsedAbove(name: Ts.Identifier, owner: Ts.Statement): boolean {
    const symbol = checker.getSymbolAtLocation(name);
    let found = false;
    const visit = (node: Ts.Node): void => {
      if (found || ts.isTypeNode(node)) return;
      if (ts.isIdentifier(node) && node.text === name.text && checker.getSymbolAtLocation(node) === symbol) found = true;
      ts.forEachChild(node, visit);
    };
    for (const s of source.statements) {
      if (s === owner) break;
      visit(s);
    }
    return found;
  }

  const kept = source.statements.filter(
    (s) => !ts.isImportDeclaration(s) && !ts.isInterfaceDeclaration(s) && !ts.isTypeAliasDeclaration(s),
  );
  const early = new Set<string>();
  const exported: string[] = [];
  for (const s of kept) {
    for (const name of namesIn(s)) {
      if (isUsedAbove(name, s)) {
        if (ts.isClassDeclaration(s)) fail(name, 'move this class up');
        early.add(safeName(name.text));
      }
      if (isExported(s)) exported.push(safeName(name.text));
    }
  }
  const head = source.statements.filter(ts.isImportDeclaration).map(imports).join('');
  let previous: Ts.Statement | null = null;
  const body = kept
    .map((s) => {
      const isTight = previous !== null && ts.isVariableStatement(previous) && ts.isVariableStatement(s) && !hasBlankLineAbove(s);
      previous = s;
      return (isTight ? '' : '\n') + commentsAbove(s) + statement(s, (name) => early.has(name));
    })
    .join('');
  return (
    (usesLists ? `local Lists = require("${requirePath('Lists')}")\n` : '') +
    head +
    (early.size > 0 ? `\nlocal ${[...early].join(', ')}\n` : '') +
    body +
    `\nreturn {\n${exported.map((name) => `\t${name} = ${name},\n`).join('')}}\n`
  );
}
