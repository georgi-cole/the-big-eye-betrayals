import Capacitor
import UIKit

class MainViewController: CAPBridgeViewController {
    private var gameplayActive = false
    private var allowsLandscape = false

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(GameDisplayPlugin())
        bridge?.registerPluginInstance(CinematicPackPlugin())
        bridge?.registerPluginInstance(BetrayalsOutroPlugin())
        bridge?.registerPluginInstance(BetrayalsSharePlugin())
    }

    override var supportedInterfaceOrientations: UIInterfaceOrientationMask {
        if UIDevice.current.userInterfaceIdiom == .pad {
            return .all
        }

        return allowsLandscape ? .allButUpsideDown : .portrait
    }

    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge {
        gameplayActive ? .bottom : []
    }

    func updateGameDisplay(active: Bool, allowLandscape: Bool) {
        gameplayActive = active
        setNeedsUpdateOfScreenEdgesDeferringSystemGestures()

        if allowsLandscape != allowLandscape {
            allowsLandscape = allowLandscape
            if #available(iOS 16.0, *) {
                setNeedsUpdateOfSupportedInterfaceOrientations()
                view.window?.windowScene?.requestGeometryUpdate(
                    .iOS(interfaceOrientations: supportedInterfaceOrientations)
                )
            } else {
                UIViewController.attemptRotationToDeviceOrientation()
            }
        }
        publishSafeArea()
    }

    override func viewSafeAreaInsetsDidChange() {
        super.viewSafeAreaInsetsDidChange()
        publishSafeArea()
    }

    private func publishSafeArea() {
        // Preserve the camera cutout even with the status bar hidden, and retire
        // the web startup estimate when UIKit has measured the actual window.
        let insets = view.safeAreaInsets
        webView?.evaluateJavaScript("""
            (() => {
                const style = document.documentElement.style;
                style.setProperty('--safe-area-inset-top', '\(insets.top)px');
                style.setProperty('--safe-area-inset-right', '\(insets.right)px');
                style.setProperty('--safe-area-inset-bottom', '\(insets.bottom)px');
                style.setProperty('--safe-area-inset-left', '\(insets.left)px');
                style.setProperty('--app-safe-area-top-fallback', '0px');
                window.dispatchEvent(new Event('resize'));
            })();
            """, completionHandler: nil)
    }
}

@objc(BetrayalsSharePlugin)
public class BetrayalsSharePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "BetrayalsSharePlugin"
    public let jsName = "BetrayalsShare"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "open", returnType: CAPPluginReturnPromise)
    ]

    @objc func open(_ call: CAPPluginCall) {
        guard let link = call.getString("url"), let url = URL(string: link), url.scheme == "https",
              let text = call.getString("text") else {
            call.reject("Missing share content.")
            return
        }
        DispatchQueue.main.async {
            guard let presenter = self.bridge?.viewController,
                  let view = presenter.viewIfLoaded, view.window != nil,
                  presenter.presentedViewController == nil else {
                call.reject("Share sheet unavailable.")
                return
            }
            let sheet = UIActivityViewController(activityItems: [text, url], applicationActivities: nil)
            sheet.popoverPresentationController?.sourceView = view
            sheet.popoverPresentationController?.sourceRect = CGRect(
                x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1
            )
            sheet.completionWithItemsHandler = { _, completed, _, error in
                if let error {
                    call.reject(error.localizedDescription)
                } else {
                    call.resolve(["opened": completed])
                }
            }
            presenter.present(sheet, animated: true)
        }
    }
}

@objc(GameDisplayPlugin)
public class GameDisplayPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "GameDisplayPlugin"
    public let jsName = "GameDisplay"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setState", returnType: CAPPluginReturnPromise)
    ]

    private var active = false
    private var observers: [NSObjectProtocol] = []

    override public func load() {
        let center = NotificationCenter.default
        observers.append(center.addObserver(
            forName: UIApplication.willResignActiveNotification, object: nil, queue: .main
        ) { _ in
            UIApplication.shared.isIdleTimerDisabled = false
        })
        observers.append(center.addObserver(
            forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main
        ) { [weak self] _ in
            UIApplication.shared.isIdleTimerDisabled = self?.active ?? false
        })
    }

    @objc func setState(_ call: CAPPluginCall) {
        let active = call.getBool("active", false)
        let allowLandscape = call.getBool("allowLandscape", false)
        DispatchQueue.main.async {
            self.active = active
            UIApplication.shared.isIdleTimerDisabled = active && UIApplication.shared.applicationState == .active
            (self.bridge?.viewController as? MainViewController)?.updateGameDisplay(
                active: active, allowLandscape: allowLandscape
            )
            call.resolve()
        }
    }

    deinit {
        for observer in observers {
            NotificationCenter.default.removeObserver(observer)
        }
    }
}
