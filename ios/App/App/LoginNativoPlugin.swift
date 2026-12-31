import Foundation
import UIKit
import AuthenticationServices
import CryptoKit
import Capacitor
import GoogleSignIn

// Login no iPhone: Entrar com a Apple (do próprio sistema) e Google (biblioteca oficial).
// No Android quem faz isso é o @capgo/capacitor-social-login; no iPhone ele traria junto o SDK do
// Facebook, que declara rastreamento na ficha de privacidade da App Store. Por isso o login daqui é próprio.
@objc(LoginNativoPlugin)
public class LoginNativoPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LoginNativoPlugin"
    public let jsName = "LoginNativo"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "estado", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "google", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sairGoogle", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "apple", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "appleAutorizado", returnType: CAPPluginReturnPromise)
    ]

    private var pedidoApple: PedidoApple?

    // ID de cliente do Google para iPhone, posto em ios/google.xcconfig. Sem ele (ou sem o endereço de
    // volta no Info.plist) a biblioteca do Google derruba o app: aqui o login só fica "não configurado".
    private static let googleId: String? = {
        guard let id = Bundle.main.object(forInfoDictionaryKey: "GIDClientID") as? String,
              id.range(of: "^[0-9]+-[a-z0-9]+\\.apps\\.googleusercontent\\.com$", options: .regularExpression) != nil else { return nil }
        let volta = "com.googleusercontent.apps." + id.replacingOccurrences(of: ".apps.googleusercontent.com", with: "")
        let tipos = Bundle.main.object(forInfoDictionaryKey: "CFBundleURLTypes") as? [[String: Any]] ?? []
        let enderecos = tipos.flatMap { $0["CFBundleURLSchemes"] as? [String] ?? [] }
        return enderecos.contains(volta) ? id : nil
    }()

    @objc func estado(_ call: CAPPluginCall) {
        call.resolve(["google": LoginNativoPlugin.googleId != nil])
    }

    // MARK: - Google

    // silencioso = renovar a chave de quem já entrou, sem abrir tela. Devolve { token } ou { token: null }.
    @objc func google(_ call: CAPPluginCall) {
        guard let id = LoginNativoPlugin.googleId else {
            call.reject("O login do Google ainda não foi configurado nesta versão.", "SEM_ID")
            return
        }
        let escopos = call.getArray("escopos", String.self) ?? []
        let silencioso = call.getBool("silencioso") ?? false
        let dica = call.getString("email")

        DispatchQueue.main.async {
            let google = GIDSignIn.sharedInstance
            google.configuration = GIDConfiguration(clientID: id)

            let responder: (GIDGoogleUser?, Error?) -> Void = { usuario, erro in
                if let usuario = usuario {
                    call.resolve(["token": usuario.accessToken.tokenString])
                } else if silencioso || (erro as? GIDSignInError)?.code == .canceled {
                    call.resolve(["token": NSNull()])
                } else {
                    call.reject("Google: \(erro?.localizedDescription ?? "sem resposta")", "GOOGLE")
                }
            }
            let entrar = {
                guard let tela = self.bridge?.viewController else { return call.reject("Tela indisponível", "TELA") }
                google.signIn(withPresenting: tela, hint: dica, additionalScopes: escopos) { resultado, erro in
                    responder(resultado?.user, erro)
                }
            }

            guard google.hasPreviousSignIn() else {
                return silencioso ? responder(nil, nil) : entrar()
            }
            google.restorePreviousSignIn { usuario, _ in
                guard let usuario = usuario else {
                    return silencioso ? responder(nil, nil) : entrar()
                }
                let faltam = escopos.filter { !(usuario.grantedScopes ?? []).contains($0) }
                if silencioso || faltam.isEmpty { return responder(usuario, nil) }
                guard let tela = self.bridge?.viewController else { return call.reject("Tela indisponível", "TELA") }
                usuario.addScopes(faltam, presenting: tela) { resultado, erro in
                    responder(resultado?.user, erro)
                }
            }
        }
    }

    @objc func sairGoogle(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            GIDSignIn.sharedInstance.signOut()
            call.resolve()
        }
    }

    // MARK: - Apple

    // O número sorteado (nonce) vai embaralhado para a Apple e puro para o nosso servidor: assim um
    // comprovante copiado de outro lugar não serve para entrar.
    @objc func apple(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.pedidoApple == nil else { return call.reject("Já existe um pedido de login aberto", "OCUPADO") }
            let nonce = (0..<32).map { _ in String(format: "%02x", UInt8.random(in: .min ... .max)) }.joined()
            let pedido = PedidoApple(janela: self.bridge?.viewController?.view.window) { [weak self] resultado in
                self?.pedidoApple = nil
                switch resultado {
                case .success(let credencial):
                    guard let dados = credencial.identityToken, let token = String(data: dados, encoding: .utf8) else {
                        return call.reject("A Apple não devolveu o comprovante do login", "APPLE")
                    }
                    let nome = credencial.fullName.map { PersonNameComponentsFormatter().string(from: $0) } ?? ""
                    call.resolve([
                        "token": token,
                        "codigo": credencial.authorizationCode.flatMap { String(data: $0, encoding: .utf8) } ?? "",
                        "nonce": nonce,
                        "usuario": credencial.user,
                        "nome": nome
                    ])
                case .failure(let erro):
                    if (erro as? ASAuthorizationError)?.code == .canceled {
                        call.resolve(["token": NSNull()])
                    } else {
                        call.reject("Apple: \(erro.localizedDescription)", "APPLE")
                    }
                }
            }
            self.pedidoApple = pedido
            pedido.abrir(nonce: SHA256.hash(data: Data(nonce.utf8)).map { String(format: "%02x", $0) }.joined())
        }
    }

    // A pessoa tirou a permissão em Ajustes › Conta Apple? { autorizado: false } só quando a Apple diz que sim.
    @objc func appleAutorizado(_ call: CAPPluginCall) {
        guard let usuario = call.getString("usuario"), !usuario.isEmpty else {
            call.resolve(["autorizado": true])
            return
        }
        ASAuthorizationAppleIDProvider().getCredentialState(forUserID: usuario) { estado, erro in
            call.resolve(["autorizado": erro != nil || estado != .revoked])
        }
    }
}

private class PedidoApple: NSObject, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    private let janela: UIWindow?
    private let aoTerminar: (Result<ASAuthorizationAppleIDCredential, Error>) -> Void

    init(janela: UIWindow?, aoTerminar: @escaping (Result<ASAuthorizationAppleIDCredential, Error>) -> Void) {
        self.janela = janela
        self.aoTerminar = aoTerminar
    }

    func abrir(nonce: String) {
        let pedido = ASAuthorizationAppleIDProvider().createRequest()
        pedido.requestedScopes = [.fullName, .email]
        pedido.nonce = nonce
        let controle = ASAuthorizationController(authorizationRequests: [pedido])
        controle.delegate = self
        controle.presentationContextProvider = self
        controle.performRequests()
    }

    func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        janela ?? ASPresentationAnchor()
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        if let credencial = authorization.credential as? ASAuthorizationAppleIDCredential {
            aoTerminar(.success(credencial))
        } else {
            aoTerminar(.failure(ASAuthorizationError(.invalidResponse)))
        }
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        aoTerminar(.failure(error))
    }
}
