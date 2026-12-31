import UIKit
import WebKit
import Capacitor

// A tela do app (o WebView do Capacitor) com os plugins próprios do iPhone.
class TelaPrincipal: CAPBridgeViewController {

    // Mesmo preto do cabeçalho e da abertura (#0d0d0d)
    static let fundo = UIColor(red: 13 / 255, green: 13 / 255, blue: 13 / 255, alpha: 1)

    // O WebView não segura o uiDelegate; quem segura é a tela.
    private var avisos: AvisosEmPortugues?

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(LoginNativoPlugin())
        bridge?.registerPluginInstance(AbrirArquivoPlugin())
        view.backgroundColor = TelaPrincipal.fundo

        avisos = AvisosEmPortugues(original: webView?.uiDelegate, tela: self)
        webView?.uiDelegate = avisos
    }
}

// As perguntas do app ("Sair sem salvar?", "Excluir este freela?") saem do Capacitor com o botão "Cancel" em inglês.
// Aqui só a pergunta de sim ou não é refeita em português; todo o resto continua com o Capacitor.
final class AvisosEmPortugues: NSObject, WKUIDelegate {
    private weak var original: (NSObjectProtocol & WKUIDelegate)?
    private weak var tela: UIViewController?

    init(original: WKUIDelegate?, tela: UIViewController) {
        self.original = original
        self.tela = tela
    }

    override func responds(to seletor: Selector!) -> Bool {
        super.responds(to: seletor) || (original?.responds(to: seletor) ?? false)
    }

    override func forwardingTarget(for seletor: Selector!) -> Any? {
        original?.responds(to: seletor) == true ? original : super.forwardingTarget(for: seletor)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        // Sem resposta o JavaScript fica parado: se não der para mostrar a pergunta, vale "não".
        guard let tela, tela.viewIfLoaded?.window != nil, !(tela.presentedViewController is UIAlertController) else {
            completionHandler(false)
            return
        }
        let aviso = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        aviso.addAction(UIAlertAction(title: "Cancelar", style: .cancel) { _ in completionHandler(false) })
        aviso.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        (tela.presentedViewController ?? tela).present(aviso, animated: true)
    }
}
