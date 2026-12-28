package br.com.pulodogatoead.controlefreelas;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import androidx.core.content.FileProvider;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;

// Abre um arquivo gravado pelo app (o PDF da invoice) no leitor do aparelho.
// O WebView não mostra PDF nem abre outra aba, como o navegador faz.
@CapacitorPlugin(name = "AbrirArquivo")
public class AbrirArquivoPlugin extends Plugin {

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
}
