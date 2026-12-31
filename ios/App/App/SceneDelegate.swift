import UIKit
import Capacitor
import GoogleSignIn

// O iOS 27 exige o ciclo de vida por cenas. A janela vem do Main.storyboard (Info.plist, UIApplicationSceneManifest);
// aqui só repassamos ao Capacitor e ao login do Google os endereços que abrem o app.
class SceneDelegate: UIResponder, UIWindowSceneDelegate {

    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        window?.backgroundColor = TelaPrincipal.fundo
        if !connectionOptions.urlContexts.isEmpty {
            self.scene(scene, openURLContexts: connectionOptions.urlContexts)
        }
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        for contexto in URLContexts {
            if GIDSignIn.sharedInstance.handle(contexto.url) { continue }
            _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, open: contexto.url, options: [:])
        }
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, continue: userActivity, restorationHandler: { _ in })
    }
}
