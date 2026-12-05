import AVFoundation
import Capacitor
import UIKit

@objc(BetrayalsOutroPlugin)
public class BetrayalsOutroPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "BetrayalsOutroPlugin"
    public let jsName = "BetrayalsOutro"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise)
    ]

    private var activeCall: CAPPluginCall?
    private var surface: OutroVideoView?
    private var observers: [NSObjectProtocol] = []
    private var statusObserver: NSKeyValueObservation?

    @objc func play(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.activeCall == nil, let host = self.bridge?.viewController?.view else {
                call.reject("Outro playback is unavailable")
                return
            }
            let file: String
            switch call.getString("clip") {
            case "credits": file = "betrayals-credits"
            case "promo": file = "kolequant-promo"
            default:
                call.reject("Unknown outro clip")
                return
            }
            guard let url = Bundle.main.url(forResource: file, withExtension: "mp4",
                                           subdirectory: "public/assets/betrayals/outro") else {
                call.reject("Bundled outro clip could not be found")
                return
            }

            let item = AVPlayerItem(url: url)
            let player = AVPlayer(playerItem: item)
            player.volume = Float(min(max(call.getDouble("volume", 0), 0), 1))
            let surface = OutroVideoView(player: player) { [weak self] in self?.finish() }
            self.activeCall = call
            self.surface = surface
            host.addSubview(surface)
            NSLayoutConstraint.activate([
                surface.leadingAnchor.constraint(equalTo: host.leadingAnchor),
                surface.trailingAnchor.constraint(equalTo: host.trailingAnchor),
                surface.topAnchor.constraint(equalTo: host.topAnchor),
                surface.bottomAnchor.constraint(equalTo: host.bottomAnchor)
            ])

            let notifications = NotificationCenter.default
            self.observers = [
                notifications.addObserver(forName: .AVPlayerItemDidPlayToEndTime, object: item,
                                          queue: .main) { [weak self] _ in self?.finish(item: item) },
                notifications.addObserver(forName: .AVPlayerItemFailedToPlayToEndTime, object: item,
                                          queue: .main) { [weak self] _ in self?.finish(item: item, failed: true) }
            ]
            self.statusObserver = item.observe(\.status, options: [.initial, .new]) { [weak self] item, _ in
                guard item.status == .failed else { return }
                DispatchQueue.main.async {
                    self?.finish(item: item, failed: true)
                }
            }
            player.play()
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.finish()
            call.resolve()
        }
    }

    private func finish(item: AVPlayerItem? = nil, failed: Bool = false) {
        if let item = item, surface?.playerLayer.player?.currentItem !== item { return }
        guard let call = activeCall else { return }
        activeCall = nil
        statusObserver = nil
        for observer in observers { NotificationCenter.default.removeObserver(observer) }
        observers.removeAll()
        surface?.playerLayer.player?.pause()
        surface?.removeFromSuperview()
        surface = nil
        if failed {
            call.reject("The native outro player could not decode the video")
        } else {
            call.resolve()
        }
    }
}

private final class OutroVideoView: UIView {
    override class var layerClass: AnyClass { AVPlayerLayer.self }
    var playerLayer: AVPlayerLayer { layer as! AVPlayerLayer }

    init(player: AVPlayer, skip: @escaping () -> Void) {
        super.init(frame: .zero)
        translatesAutoresizingMaskIntoConstraints = false
        backgroundColor = UIColor(red: 0.024, green: 0.008, blue: 0.016, alpha: 1)
        accessibilityViewIsModal = true
        playerLayer.player = player
        playerLayer.videoGravity = .resizeAspect

        var configuration = UIButton.Configuration.filled()
        configuration.title = NSLocalizedString("Skip", comment: "Skip a season outro video")
        configuration.image = UIImage(systemName: "xmark")
        configuration.imagePlacement = .trailing
        configuration.imagePadding = 9
        configuration.cornerStyle = .capsule
        configuration.baseBackgroundColor = UIColor(white: 0.08, alpha: 0.9)
        configuration.baseForegroundColor = .white
        let button = UIButton(configuration: configuration, primaryAction: UIAction { _ in skip() })
        button.translatesAutoresizingMaskIntoConstraints = false
        addSubview(button)
        NSLayoutConstraint.activate([
            button.topAnchor.constraint(equalTo: safeAreaLayoutGuide.topAnchor, constant: 12),
            button.trailingAnchor.constraint(equalTo: safeAreaLayoutGuide.trailingAnchor, constant: -12),
            button.heightAnchor.constraint(greaterThanOrEqualToConstant: 44)
        ])
    }

    required init?(coder: NSCoder) { return nil }
}
