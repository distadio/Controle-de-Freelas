package br.com.pulodogatoead.controlefreelas;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.core.content.FileProvider;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;

// Abre um arquivo gravado pelo app (o PDF da invoice) no leitor do aparelho.
// O WebView não mostra PDF nem abre outra aba, como o navegador faz. Também leva o relatório para a
// tela de imprimir do Android, que salva em PDF: dentro do app, o window.print() não faz nada.
@CapacitorPlugin(name = "AbrirArquivo")
public class AbrirArquivoPlugin extends Plugin {

    // A página do relatório: precisa continuar viva enquanto a tela de imprimir a desenha
    private WebView pagina;

    @PluginMethod
    public void abrir(PluginCall call) {
        String caminho = Uri.parse(call.getString("uri", "")).getPath();
        if (caminho == null || caminho.isEmpty()) {
            call.reject("Arquivo não informado");
            return;
        }
        try {
            Uri endereco = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", new File(caminho));
            Intent ver = new Intent(Intent.ACTION_VIEW);
            ver.setDataAndType(endereco, call.getString("tipo", "application/pdf"));
            ver.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(ver);
            call.resolve();
        } catch (ActivityNotFoundException semLeitor) {
            call.reject("Nenhum aplicativo abre este arquivo", "SEM_LEITOR");
        } catch (IllegalArgumentException foraDaPasta) {
            call.reject("Arquivo fora das pastas do app", foraDaPasta);
        }
    }

    @PluginMethod
    public void htmlParaPdf(PluginCall call) {
        String html = call.getString("html");
        String nome = call.getString("nome");
        if (html == null || nome == null) {
            call.reject("Faltou o conteúdo ou o nome do PDF");
            return;
        }
        getActivity().runOnUiThread(() -> {
            PrintManager impressao = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
            if (impressao == null) {
                call.reject("Este aparelho não imprime nem salva em PDF");
                return;
            }
            if (pagina != null) pagina.destroy(); // a do relatório anterior
            pagina = new WebView(getActivity());
            pagina.setWebViewClient(new WebViewClient() {
                @Override
                public void onPageFinished(WebView tela, String endereco) {
                    try {
                        PrintAttributes folha = new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build();
                        impressao.print(nome, tela.createPrintDocumentAdapter(nome), folha);
                        call.resolve();
                    } catch (RuntimeException semImpressao) {
                        call.reject("Não foi possível abrir a tela de imprimir", semImpressao);
                    }
                }
            });
            pagina.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
        });
    }
}
