import Foundation
import UIKit
import QuickLook
import WebKit
import Capacitor

// Mostra um arquivo gravado pelo app (o PDF da invoice) no visualizador do iPhone, que já tem
// compartilhar e imprimir. É o par do AbrirArquivoPlugin.java do Android. Também monta em PDF o
// relatório, que no navegador sai pela tela de imprimir (ela não existe dentro de um app de iPhone).
@objc(AbrirArquivoPlugin)
public class AbrirArquivoPlugin: CAPPlugin, CAPBridgedPlugin, QLPreviewControllerDataSource {
    public let identifier = "AbrirArquivoPlugin"
    public let jsName = "AbrirArquivo"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "abrir", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "htmlParaPdf", returnType: CAPPluginReturnPromise)
    ]

    private var arquivo: URL?
    private var montagem: MontagemPdf?

    @objc func abrir(_ call: CAPPluginCall) {
        guard let texto = call.getString("uri"), let url = URL(string: texto), url.isFileURL,
              FileManager.default.fileExists(atPath: url.path) else {
            call.reject("Arquivo não encontrado")
            return
        }
        DispatchQueue.main.async { self.mostrar(url, call) }
    }

    @objc func htmlParaPdf(_ call: CAPPluginCall) {
        guard let html = call.getString("html"), let nome = call.getString("nome") else {
            call.reject("Faltou o conteúdo ou o nome do PDF")
            return
        }
        let destino = FileManager.default.temporaryDirectory.appendingPathComponent((nome as NSString).lastPathComponent)
        DispatchQueue.main.async {
            guard self.montagem == nil else { return call.reject("Já existe um PDF sendo montado") }
            self.montagem = MontagemPdf(html: html) { [weak self] dados in
                self?.montagem = nil
                guard let dados = dados, (try? dados.write(to: destino)) != nil else {
                    return call.reject("Não foi possível montar o PDF")
                }
                self?.mostrar(destino, call)
            }
        }
    }

    private func mostrar(_ url: URL, _ call: CAPPluginCall) {
        guard let tela = bridge?.viewController, tela.presentedViewController == nil else {
            call.reject("Já existe uma tela aberta")
            return
        }
        arquivo = url
        let visor = QLPreviewController()
        visor.dataSource = self
        tela.present(visor, animated: true) { call.resolve() }
    }

    public func numberOfPreviewItems(in controller: QLPreviewController) -> Int { arquivo == nil ? 0 : 1 }

    public func previewController(_ controller: QLPreviewController, previewItemAt index: Int) -> QLPreviewItem {
        (arquivo ?? URL(fileURLWithPath: "/")) as NSURL
    }
}

// Carrega a página fora da tela e a divide em folhas A4 com margem
private class MontagemPdf: NSObject, WKNavigationDelegate {
    private let pagina = WKWebView(frame: CGRect(x: 0, y: 0, width: 595, height: 842))
    private var aoTerminar: ((Data?) -> Void)?

    init(html: String, aoTerminar: @escaping (Data?) -> Void) {
        self.aoTerminar = aoTerminar
        super.init()
        pagina.navigationDelegate = self
        pagina.loadHTMLString(html, baseURL: nil)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        let desenho = FolhaA4()
        desenho.addPrintFormatter(webView.viewPrintFormatter(), startingAtPageAt: 0)
        let dados = NSMutableData()
        UIGraphicsBeginPDFContextToData(dados, desenho.paperRect, nil)
        for i in 0..<max(1, desenho.numberOfPages) {
            UIGraphicsBeginPDFPage()
            desenho.drawPage(at: i, in: UIGraphicsGetPDFContextBounds())
        }
        UIGraphicsEndPDFContext()
        terminar(dados as Data)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { terminar(nil) }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { terminar(nil) }

    private func terminar(_ dados: Data?) {
        aoTerminar?(dados)
        aoTerminar = nil
    }
}

private class FolhaA4: UIPrintPageRenderer {
    override var paperRect: CGRect { CGRect(x: 0, y: 0, width: 595.2, height: 841.8) }
    override var printableRect: CGRect { paperRect.insetBy(dx: 28, dy: 28) }
}
