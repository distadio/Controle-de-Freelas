import Foundation
import UIKit
import QuickLook
import Capacitor

// Mostra um arquivo gravado pelo app (o PDF da invoice) no visualizador do iPhone, que já tem
// compartilhar e imprimir. É o par do AbrirArquivoPlugin.java do Android.
@objc(AbrirArquivoPlugin)
public class AbrirArquivoPlugin: CAPPlugin, CAPBridgedPlugin, QLPreviewControllerDataSource {
    public let identifier = "AbrirArquivoPlugin"
    public let jsName = "AbrirArquivo"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "abrir", returnType: CAPPluginReturnPromise)
    ]

    private var arquivo: URL?

    @objc func abrir(_ call: CAPPluginCall) {
        guard let texto = call.getString("uri"), let url = URL(string: texto), url.isFileURL,
              FileManager.default.fileExists(atPath: url.path) else {
            call.reject("Arquivo não encontrado")
            return
        }
        DispatchQueue.main.async {
            guard let tela = self.bridge?.viewController, tela.presentedViewController == nil else {
                call.reject("Já existe uma tela aberta")
                return
            }
            self.arquivo = url
            let visor = QLPreviewController()
            visor.dataSource = self
            tela.present(visor, animated: true) { call.resolve() }
        }
    }

    public func numberOfPreviewItems(in controller: QLPreviewController) -> Int { arquivo == nil ? 0 : 1 }

    public func previewController(_ controller: QLPreviewController, previewItemAt index: Int) -> QLPreviewItem {
        (arquivo ?? URL(fileURLWithPath: "/")) as NSURL
    }
}
