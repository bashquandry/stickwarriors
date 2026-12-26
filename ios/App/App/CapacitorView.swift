import SwiftUI
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        GameViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

/// Hides the status bar here because Capacitor's own setting would also fade the home indicator,
/// and iOS then stops protecting the screen edges from swipes.
class GameViewController: CAPBridgeViewController {
    override var prefersStatusBarHidden: Bool { true }
}
