// Apple's own "Enjoying Durar?" rating prompt, for the app's web code (src/lib/reviewPrompt.ts decides
// when to ask). The owner, 12 Dec 2026, preparing the launch. Apple's rules (App Review 5.6.1) allow only this
// prompt; iOS itself decides whether it really shows (at most three times a year per person, never in
// TestFlight). A plugin of the app's own, registered by DurarBridgeViewController below.

import Capacitor
import StoreKit
import UIKit

@objc(DurarReviewPlugin)
public class DurarReviewPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "DurarReviewPlugin"
    public let jsName = "DurarReview"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "requestReview", returnType: CAPPluginReturnPromise),
    ]

    @objc func requestReview(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let scene = UIApplication.shared.connectedScenes
                .first { $0.activationState == .foregroundActive } as? UIWindowScene
            if let scene {
                if #available(iOS 16.0, *) {
                    AppStore.requestReview(in: scene)
                } else {
                    SKStoreReviewController.requestReview(in: scene)
                }
            }
            call.resolve()
        }
    }
}

/// The app's web view controller: Capacitor's own, plus the app's plugins (SceneDelegate.swift).
class DurarBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(DurarReviewPlugin())
    }
}
