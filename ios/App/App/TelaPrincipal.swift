import UIKit
import Capacitor

// A tela do app (o WebView do Capacitor) com os plugins próprios do iPhone.
class TelaPrincipal: CAPBridgeViewController {

    // Mesmo preto do cabeçalho e da abertura (#0d0d0d)
    static let fundo = UIColor(red: 13 / 255, green: 13 / 255, blue: 13 / 255, alpha: 1)

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(LoginNativoPlugin())
        bridge?.registerPluginInstance(AbrirArquivoPlugin())
        view.backgroundColor = TelaPrincipal.fundo
    }
}
