<?php
// Controle de Freelas: servidor das contas, do Mural e da rede de contatos.
// Um arquivo só, chamado como /app/api/index.php?r=<rota>. Respostas sempre em JSON.

define('CF_API', true);
ini_set('display_errors', '0'); // erros vão para o registro do servidor, nunca para a resposta
error_reporting(E_ALL);
date_default_timezone_set('America/Sao_Paulo');
require __DIR__ . '/_lib/base.php';
require __DIR__ . '/_lib/extras.php';
require __DIR__ . '/_lib/eventos.php';
require __DIR__ . '/_lib/pessoas.php';
require __DIR__ . '/_lib/apple.php';

cf_cors();

$rota = isset($_GET['r']) && is_string($_GET['r']) ? trim($_GET['r'], '/') : '';
$metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';

$rotas = [
    'estado' => ['GET', 'rota_estado'],
    'entrar' => ['POST', 'rota_entrar'],
    'sair' => ['POST', 'rota_sair'],
    'eu' => ['GET', 'rota_eu'],
    'perfil' => ['POST', 'rota_perfil'],
    'conta/excluir' => ['POST', 'rota_conta_excluir'],
    'posts' => ['GET', 'rota_posts'],
    'posts/criar' => ['POST', 'rota_post_criar'],
    'posts/editar' => ['POST', 'rota_post_editar'],
    'posts/vistos' => ['POST', 'rota_posts_vistos'],
    'posts/remover' => ['POST', 'rota_post_remover'],
    'posts/preenchida' => ['POST', 'rota_post_preenchida'],
    'meus-posts' => ['GET', 'rota_meus_posts'],
    'interessados' => ['GET', 'rota_interessados'],
    'interesse' => ['POST', 'rota_interesse'],
    'interesse/remover' => ['POST', 'rota_interesse_remover'],
    'denuncia' => ['POST', 'rota_denuncia'],
    'comentarios' => ['GET', 'rota_comentarios'],
    'comentario' => ['POST', 'rota_comentario'],
    'comentario/remover' => ['POST', 'rota_comentario_remover'],
    'comentario/denunciar' => ['POST', 'rota_comentario_denunciar'],
    'jobs' => ['GET', 'rota_jobs'],
    'job/convidar' => ['POST', 'rota_job_convidar'],
    'job/responder' => ['POST', 'rota_job_responder'],
    'job/cancelar' => ['POST', 'rota_job_cancelar'],
    'job/cobrar' => ['POST', 'rota_job_cobrar'],
    'job/pagar' => ['POST', 'rota_job_pagar'],
    'job/receber' => ['POST', 'rota_job_receber'],
    'job/avaliar' => ['POST', 'rota_job_avaliar'],
    'avaliacoes' => ['GET', 'rota_avaliacoes'],
    'eventos' => ['GET', 'rota_eventos'],
    'evento' => ['GET', 'rota_evento'],
    'evento/salvar' => ['POST', 'rota_evento_salvar'],
    'evento/remover' => ['POST', 'rota_evento_remover'],
    'escala/salvar' => ['POST', 'rota_escala_salvar'],
    'escala/atribuir' => ['POST', 'rota_escala_atribuir'],
    'escala/liberar' => ['POST', 'rota_escala_liberar'],
    'escala/situacao' => ['POST', 'rota_escala_situacao'],
    'escala/remover' => ['POST', 'rota_escala_remover'],
    'escala/publicar' => ['POST', 'rota_escala_publicar'],
    'ocorrencia/salvar' => ['POST', 'rota_ocorrencia_salvar'],
    'ocorrencia/remover' => ['POST', 'rota_ocorrencia_remover'],
    'perfil-publico' => ['GET', 'rota_perfil_publico'],
    'admin/comentarios' => ['GET', 'rota_admin_comentarios'],
    'admin/comentario' => ['POST', 'rota_admin_comentario'],
    'pessoa/bloquear' => ['POST', 'rota_pessoa_bloquear'],
    'pessoa/desbloquear' => ['POST', 'rota_pessoa_desbloquear'],
    'pessoa/denunciar' => ['POST', 'rota_pessoa_denunciar'],
    'bloqueados' => ['GET', 'rota_bloqueados'],
    'admin/pessoas-denunciadas' => ['GET', 'rota_admin_pessoas_denunciadas'],
    'admin/pessoa-resolver' => ['POST', 'rota_admin_pessoa_resolver'],
    'membros' => ['GET', 'rota_membros'],
    'contatos' => ['GET', 'rota_contatos'],
    'contato/pedir' => ['POST', 'rota_contato_pedir'],
    'contato/responder' => ['POST', 'rota_contato_responder'],
    'contato/remover' => ['POST', 'rota_contato_remover'],
    'patro/evento' => ['POST', 'rota_patro_evento'],
    'patro/pedido' => ['POST', 'rota_patro_pedido'],
    'admin/patrocinio' => ['GET', 'rota_admin_patrocinio'],
    'admin/pedidos' => ['GET', 'rota_admin_pedidos'],
    'admin/pedido' => ['POST', 'rota_admin_pedido'],
    'admin/pedido-imagem' => ['GET', 'rota_admin_pedido_imagem'],
    'admin/resumo' => ['GET', 'rota_admin_resumo'],
    'admin/pendentes' => ['GET', 'rota_admin_pendentes'],
    'admin/moderar' => ['POST', 'rota_admin_moderar'],
    'admin/denuncias' => ['GET', 'rota_admin_denuncias'],
    'admin/denuncia-resolver' => ['POST', 'rota_admin_denuncia_resolver'],
    'admin/funcoes' => ['GET', 'rota_admin_funcoes'],
    'admin/usuarios' => ['GET', 'rota_admin_usuarios'],
    'admin/usuario' => ['POST', 'rota_admin_usuario'],
];

if (!isset($rotas[$rota])) {
    cf_erro(404, 'rota', 'Caminho não encontrado.');
}
if ($rotas[$rota][0] !== $metodo) {
    cf_erro(405, 'metodo', 'Método não aceito.');
}

try {
    $rotas[$rota][1]();
} catch (Throwable $e) {
    error_log('controle-freelas: ' . $rota . ': ' . $e->getMessage());
    cf_erro(500, 'interno', 'Algo deu errado no servidor. Tente de novo.');
}

// ================================================================ conta

function rota_estado(): void
{
    $pasta = cf_pasta_dados();
    cf_ok([
        'ativo' => cf_abrir_db() !== null,
        'versao' => CF_VERSAO,
        'dev' => cf_dev(),
        // Diagnóstico sem expor caminhos: onde os dados ficam (1 = fora da pasta pública) e se há SQLite
        'local' => $pasta ? $pasta[1] : null,
        'sqlite' => cf_tem_sqlite(),
        // O app de iPhone só mostra "Continuar com a Apple" quando a chave da Apple está no servidor
        'apple' => cf_apple_config() !== null,
    ]);
}

function rota_entrar(): void
{
    $corpo = cf_corpo();
    $db = cf_db();
    cf_limite('entrar:' . cf_visitante(), 120, 3600);

    $identidade = null;
    $apple = false;
    if (cf_dev() && !empty($corpo['dev_email'])) {
        $email = cf_email($corpo['dev_email']);
        if ($email === '') {
            cf_erro(400, 'invalido', 'E-mail de teste inválido.');
        }
        $identidade = ['sub' => 'dev:' . strtolower($email), 'email' => strtolower($email),
            'nome' => cf_linha($corpo['dev_nome'] ?? 'Teste', 80), 'foto' => ''];
    } elseif (isset($corpo['apple_token'])) {
        $apple = true;
        $identidade = cf_apple_identidade($corpo);
        if ($identidade === null) {
            cf_erro(401, 'apple', 'Não foi possível confirmar sua conta da Apple. Tente entrar de novo.');
        }
    } else {
        $token = is_string($corpo['access_token'] ?? null) ? $corpo['access_token'] : '';
        $identidade = cf_google_identidade($token);
        if ($identidade === null) {
            cf_erro(401, 'google', 'Não foi possível confirmar sua conta do Google. Tente entrar de novo.');
        }
    }

    $agora = time();
    $u = cf_conta_do_login($identidade, $apple);
    $admin = !$apple && cf_eh_admin_email($identidade['email']); // a administração entra só pelo Google
    $novo = !$u;
    // Login que veio junto com o do backup: entra na conta que já existe, mas não cria uma nova
    if ($novo && !empty($corpo['so_existente'])) {
        cf_erro(404, 'sem_conta', 'Ainda não há conta para este login.');
    }
    if ($novo) {
        $db->prepare('INSERT INTO usuarios (google_sub, email, nome, foto, papel, criado_em, visto_em, apple_sub, email_oculto) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
            ->execute([($apple ? 'apple:' : '') . $identidade['sub'], $identidade['email'], $identidade['nome'], $identidade['foto'], $admin ? 'admin' : 'usuario', $agora, $agora,
                $apple ? $identidade['sub'] : null, !empty($identidade['oculto']) ? 1 : 0]);
        $id = (int) $db->lastInsertId();
    } else {
        $id = (int) $u['id'];
        if ($u['papel'] === 'bloqueado') {
            cf_erro(403, 'bloqueado', 'Esta conta foi bloqueada pela moderação.');
        }
        if ($apple) {
            // Conta que também tem o Google: e-mail, foto e função continuam os de lá
            $soApple = strpos($u['google_sub'], 'apple:') === 0;
            $trocaEmail = $soApple && $identidade['email'] !== '';
            $db->prepare('UPDATE usuarios SET email = ?, email_oculto = ?, visto_em = ?, nome = CASE WHEN nome = \'\' THEN ? ELSE nome END WHERE id = ?')
                ->execute([$trocaEmail ? $identidade['email'] : $u['email'], $trocaEmail ? (int) $identidade['oculto'] : (int) $u['email_oculto'], $agora, $identidade['nome'], $id]);
        } else {
            $papel = $u['papel'];
            if ($admin) {
                $papel = 'admin';
            } elseif ($papel === 'admin') {
                $papel = 'usuario';
            }
            $db->prepare('UPDATE usuarios SET email = ?, email_oculto = 0, foto = ?, papel = ?, visto_em = ?, nome = CASE WHEN nome = \'\' THEN ? ELSE nome END WHERE id = ?')
                ->execute([$identidade['email'], $identidade['foto'], $papel, $agora, $identidade['nome'], $id]);
        }
    }
    if ($apple) {
        // Guarda o que permite desfazer a ligação com a Apple quando a conta for excluída
        $renovacao = cf_apple_renovacao(is_string($corpo['codigo'] ?? null) ? $corpo['codigo'] : '', $identidade['sub']);
        if ($renovacao !== '') {
            $db->prepare('UPDATE usuarios SET apple_renovacao = ? WHERE id = ?')->execute([$renovacao, $id]);
        }
    }

    $token = bin2hex(random_bytes(32));
    $db->prepare('INSERT INTO sessoes (token_hash, usuario_id, criado_em, visto_em, expira_em) VALUES (?, ?, ?, ?, ?)')
        ->execute([hash('sha256', $token), $id, $agora, $agora, $agora + CF_SESSAO_DIAS * 86400]);
    // No máximo 10 aparelhos por conta: os mais antigos saem
    $db->prepare('DELETE FROM sessoes WHERE usuario_id = ? AND token_hash NOT IN (
        SELECT token_hash FROM sessoes WHERE usuario_id = ? ORDER BY visto_em DESC LIMIT 10)')->execute([$id, $id]);

    $q = $db->prepare('SELECT * FROM usuarios WHERE id = ?');
    $q->execute([$id]);
    $u = $q->fetch();
    cf_ok([
        'token' => $token,
        'usuario' => cf_usuario_publico($u),
        'perfil' => cf_perfil_saida(cf_perfil_de($id)),
        'novo' => $novo,
    ]);
}

function rota_sair(): void
{
    $token = cf_token_enviado();
    if ($token !== '' && cf_abrir_db() !== null) {
        cf_db()->prepare('DELETE FROM sessoes WHERE token_hash = ?')->execute([hash('sha256', $token)]);
    }
    cf_ok();
}

function cf_avisos(array $u): array
{
    $db = cf_db();
    $q = $db->prepare('SELECT COUNT(*) FROM contatos WHERE para_id = ? AND status = \'pendente\'' . cf_sem_bloqueio('contatos.de_id', $u['id']));
    $q->execute([$u['id']]);
    $pedidos = (int) $q->fetchColumn();
    $q = $db->prepare('SELECT COUNT(*) FROM interesses i JOIN posts p ON p.id = i.post_id WHERE p.usuario_id = ? AND p.status = \'aprovado\''
        . cf_sem_bloqueio('i.usuario_id', $u['id']));
    $q->execute([$u['id']]);
    $interessados = (int) $q->fetchColumn();
    $q = $db->prepare('SELECT COUNT(*) FROM posts WHERE usuario_id = ? AND status IN (\'pendente\', \'aprovado\', \'rejeitado\')');
    $q->execute([$u['id']]);
    $meusPosts = (int) $q->fetchColumn();
    $avisos = ['pedidos_contato' => $pedidos, 'interessados' => $interessados, 'meus_posts' => $meusPosts, 'trabalhos' => cf_avisos_jobs($u['id'])];
    if ($u['admin']) {
        $avisos['pendentes'] = (int) $db->query('SELECT COUNT(*) FROM posts WHERE status = \'pendente\'')->fetchColumn();
        $avisos['denuncias'] = (int) $db->query('SELECT COUNT(DISTINCT post_id) FROM denuncias WHERE resolvida = 0')->fetchColumn()
            + (int) $db->query('SELECT COUNT(*) FROM comentarios WHERE oculto = 1')->fetchColumn()
            + cf_pessoas_denunciadas();
        $avisos['pedidos_patrocinio'] = (int) $db->query('SELECT COUNT(*) FROM patro_pedidos WHERE status = \'novo\'')->fetchColumn();
    }
    return $avisos;
}

function rota_eu(): void
{
    $u = cf_usuario();
    cf_ok([
        'usuario' => cf_usuario_publico($u),
        'perfil' => cf_perfil_saida(cf_perfil_de($u['id'])),
        'avisos' => cf_avisos($u),
    ]);
}

function rota_perfil(): void
{
    $u = cf_usuario();
    $corpo = cf_corpo();
    cf_limite('perfil:' . $u['id'], 60, 3600);
    $p = $corpo['perfil'] ?? null;
    if (!is_array($p)) {
        cf_erro(400, 'invalido', 'Perfil inválido.');
    }
    $tipos = cf_lista($p['tipos'] ?? [], ['freela', 'parceiro']);
    if (!$tipos) {
        $tipos = ['freela'];
    }
    $nome = cf_linha($p['nome'] ?? '', 60);
    $cidade = cf_linha($p['cidade'] ?? '', 60);
    $uf = in_array($p['uf'] ?? '', CF_UFS, true) ? $p['uf'] : '';
    $areas = cf_lista($p['areas'] ?? [], CF_AREAS);
    $funcoes = [];
    $entrada = is_array($p['funcoes'] ?? null) ? $p['funcoes'] : [];
    foreach ($areas as $area) {
        $lista = [];
        $vistas = [];
        foreach ((is_array($entrada[$area] ?? null) ? $entrada[$area] : []) as $f) {
            $f = cf_linha($f, 40);
            $k = cf_chave($f);
            if ($f === '' || isset($vistas[$k]) || count($lista) >= 12) {
                continue;
            }
            $vistas[$k] = true;
            $lista[] = $f;
        }
        $funcoes[$area] = $lista;
    }
    $conteudos = cf_lista($p['conteudos'] ?? [], CF_CONTEUDOS);
    $sobre = cf_txt($p['sobre'] ?? '', 300);
    $whatsapp = cf_whats($p['whatsapp'] ?? '');
    $linkedin = cf_rede_social($p['linkedin'] ?? '', 'linkedin');
    if ($linkedin === null) {
        cf_erro(400, 'linkedin', 'O LinkedIn não parece válido. Cole o endereço do seu perfil, como linkedin.com/in/seu-nome.');
    }
    $instagram = cf_rede_social($p['instagram'] ?? '', 'instagram');
    if ($instagram === null) {
        cf_erro(400, 'instagram', 'O Instagram não parece válido. Escreva o seu @ ou cole o endereço do perfil.');
    }
    $drt = cf_drt($p['drt'] ?? '');
    $drtUf = $drt !== '' && in_array($p['drt_uf'] ?? '', CF_UFS, true) ? $p['drt_uf'] : '';
    $drtCategoria = $drt !== '' && in_array($p['drt_categoria'] ?? '', CF_DRT_CATEGORIAS, true) ? $p['drt_categoria'] : '';
    $mostrarEmail = !empty($p['mostrar_email']) ? 1 : 0;
    // Só aparece na busca quem tem nome e ao menos uma área
    $visivel = (!empty($p['visivel']) && $nome !== '' && $areas) ? 1 : 0;

    cf_db()->prepare('INSERT INTO perfis (usuario_id, tipos, nome, cidade, uf, areas, funcoes, conteudos, sobre, whatsapp, mostrar_email, visivel, atualizado_em, linkedin, instagram, drt, drt_uf, drt_categoria)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (usuario_id) DO UPDATE SET tipos = excluded.tipos, nome = excluded.nome, cidade = excluded.cidade,
            uf = excluded.uf, areas = excluded.areas, funcoes = excluded.funcoes, conteudos = excluded.conteudos,
            sobre = excluded.sobre, whatsapp = excluded.whatsapp, mostrar_email = excluded.mostrar_email,
            visivel = excluded.visivel, atualizado_em = excluded.atualizado_em,
            linkedin = excluded.linkedin, instagram = excluded.instagram,
            drt = excluded.drt, drt_uf = excluded.drt_uf, drt_categoria = excluded.drt_categoria')
        ->execute([$u['id'], json_encode($tipos), $nome, $cidade, $uf, json_encode($areas),
            json_encode((object) $funcoes, JSON_UNESCAPED_UNICODE), json_encode($conteudos), $sobre, $whatsapp, $mostrarEmail, $visivel, time(), $linkedin, $instagram, $drt, $drtUf, $drtCategoria]);
    if ($nome !== '') {
        cf_db()->prepare('UPDATE usuarios SET nome = ? WHERE id = ?')->execute([$nome, $u['id']]);
    }
    cf_ok(['perfil' => cf_perfil_saida(cf_perfil_de($u['id']))]);
}

function rota_conta_excluir(): void
{
    $u = cf_usuario();
    // Apaga a conta e tudo o que é dela (perfil, posts, interesses, contatos, sessões)
    $revogada = cf_apple_revogar($u);
    cf_db()->prepare('DELETE FROM usuarios WHERE id = ?')->execute([$u['id']]);
    cf_ok($revogada === null ? [] : ['apple_revogada' => $revogada]);
}

// ================================================================ posts

function rota_posts(): void
{
    $db = cf_db();
    cf_limite('posts:' . cf_visitante(), 3000, 3600);
    // Um dia de folga: quem decide o que já venceu é o aparelho, no fuso de quem usa
    $ontem = cf_mais_dias(cf_hoje(), -1);
    $u = cf_usuario(false);
    // Quem tem conta não vê posts nem comentários de quem bloqueou (ou de quem o bloqueou)
    $q = $db->prepare('SELECT p.*, u.papel AS autor_papel FROM posts p JOIN usuarios u ON u.id = p.usuario_id
        WHERE p.status = \'aprovado\' AND u.papel != \'bloqueado\' AND (p.expira_em IS NULL OR p.expira_em >= ?)
        ' . ($u ? 'AND (p.tipo = \'comunicado\' OR (1 = 1' . cf_sem_bloqueio('p.usuario_id', $u['id']) . '))' : '') . '
        ORDER BY p.publicado_em DESC, p.criado_em DESC LIMIT 300');
    $q->execute([$ontem]);
    $posts = array_map('cf_post_saida', $q->fetchAll());
    // Quantos comentários cada post tem (para o botão do Mural)
    $n = $db->query('SELECT post_id, COUNT(*) AS n FROM comentarios WHERE oculto = 0'
        . ($u ? cf_sem_bloqueio('comentarios.usuario_id', $u['id']) : '') . ' GROUP BY post_id')->fetchAll(PDO::FETCH_KEY_PAIR);
    foreach ($posts as &$p) {
        $p['comentarios'] = (int) ($n[$p['id']] ?? 0);
    }
    unset($p);

    $meus = [];
    if ($u) {
        $q = $db->prepare('SELECT post_id FROM interesses WHERE usuario_id = ?');
        $q->execute([$u['id']]);
        $meus = $q->fetchAll(PDO::FETCH_COLUMN);
    }
    cf_ok(['posts' => $posts, 'meus_interesses' => $meus]);
}

// Confere e arruma os campos de um post (vale para publicar e para editar).
function cf_post_campos(array $p, array $u, ?array $perfil, bool $confiavel): array
{
    $hoje = cf_hoje();
    $tipo = is_string($p['tipo'] ?? null) ? $p['tipo'] : '';
    if (!in_array($tipo, CF_TIPOS_POST, true) || ($tipo === 'comunicado' && !$u['admin'])) {
        cf_erro(400, 'tipo', 'Escolha o tipo do post.');
    }
    $titulo = cf_linha($p['titulo'] ?? '', 90);
    $texto = cf_txt($p['texto'] ?? '', 1500);
    if (mb_strlen($titulo) < 4) {
        cf_erro(400, 'titulo', 'Escreva um título (pelo menos 4 letras).');
    }
    if (mb_strlen($texto) < 10) {
        cf_erro(400, 'texto', 'Escreva o texto do post (pelo menos 10 letras).');
    }
    $autor = cf_linha($p['autor_nome'] ?? '', 60);
    if ($autor === '') {
        $autor = ($perfil && $perfil['nome'] !== '') ? $perfil['nome'] : $u['nome'];
    }
    if ($autor === '') {
        cf_erro(400, 'autor', 'Diga quem está publicando (seu nome ou o da empresa).');
    }

    // A "bolha": só a administração e parceiros verificados publicam para todas as áreas
    if (($p['areas'] ?? null) === 'todas' && $confiavel) {
        $areas = 'todas';
    } else {
        $lista = cf_lista($p['areas'] ?? [], CF_AREAS);
        if (!$lista) {
            cf_erro(400, 'areas', 'Escolha ao menos uma área para o post.');
        }
        if (count($lista) > 4 && !$confiavel) {
            cf_erro(400, 'areas', 'Escolha até 4 áreas. Assim o post chega em quem interessa.');
        }
        $areas = json_encode($lista);
    }

    $data = cf_data($p['data'] ?? null);
    $dataFim = cf_data($p['data_fim'] ?? null);
    if ($dataFim !== null && $data === null) {
        $data = $dataFim;
        $dataFim = null;
    }
    if ($data !== null && $dataFim !== null && $dataFim < $data) {
        cf_erro(400, 'datas', 'A data final é antes da data de início.');
    }
    if ($dataFim === $data) {
        $dataFim = null;
    }
    $ultimoDia = $dataFim ?: $data;
    if ($ultimoDia !== null && $ultimoDia < cf_mais_dias($hoje, -1)) {
        cf_erro(400, 'datas', 'Essa data já passou.');
    }
    $limite = cf_mais_dias($hoje, CF_POST_DIAS_MAX);
    $expira = cf_data($p['expira_em'] ?? null);
    if ($expira === null) {
        $expira = $ultimoDia ?: cf_mais_dias($hoje, CF_POST_DIAS);
    }
    if ($expira > $limite && !$u['admin']) {
        $expira = $limite;
    }

    $instagram = null;
    if (!empty($p['instagram'])) {
        $instagram = cf_url($p['instagram']);
        $host = $instagram ? strtolower((string) parse_url($instagram, PHP_URL_HOST)) : '';
        if ($instagram === null || !preg_match('/(^|\.)instagram\.com$/', $host)) {
            cf_erro(400, 'instagram', 'O link do Instagram deve começar com https://www.instagram.com/');
        }
    }
    $link = null;
    if (!empty($p['link'])) {
        $link = cf_url($p['link']);
        if ($link === null) {
            cf_erro(400, 'link', 'O link deve começar com https://');
        }
    }
    $whats = cf_whats($p['contato']['whatsapp'] ?? '');
    if (!empty($p['contato']['whatsapp']) && $whats === '') {
        cf_erro(400, 'whatsapp', 'WhatsApp inválido. Use o número com DDD.');
    }
    $email = cf_email($p['contato']['email'] ?? '');
    if (!empty($p['contato']['email']) && $email === '') {
        cf_erro(400, 'email', 'E-mail de contato inválido.');
    }

    return [
        'tipo' => $tipo, 'titulo' => $titulo, 'texto' => $texto, 'autor_nome' => $autor, 'areas' => $areas,
        'regiao' => cf_linha($p['regiao'] ?? '', 60) ?: null, 'data' => $data, 'data_fim' => $dataFim,
        'hora' => cf_hora($p['hora'] ?? null), 'local' => cf_linha($p['local'] ?? '', 100) ?: null,
        'valor' => cf_linha($p['valor'] ?? '', 40) ?: null, 'link' => $link,
        'link_rotulo' => $link ? (cf_linha($p['link_rotulo'] ?? '', 40) ?: null) : null, 'instagram' => $instagram,
        'contato_whatsapp' => $whats ?: null, 'contato_email' => $email ?: null, 'expira_em' => $expira,
        // Só vaga e freela pedem o registro profissional (DRT/SRTE)
        'exige_drt' => in_array($tipo, ['vaga', 'freela'], true) && !empty($p['exige_drt']) ? 1 : 0,
    ];
}

function rota_post_criar(): void
{
    $u = cf_usuario();
    $corpo = cf_corpo();
    $db = cf_db();
    $p = $corpo['post'] ?? null;
    if (!is_array($p)) {
        cf_erro(400, 'invalido', 'Post inválido.');
    }
    $perfil = cf_perfil_de($u['id']);
    $tiposPerfil = $perfil ? cf_json($perfil['tipos'], []) : [];
    $confiavel = in_array($u['papel'], ['admin', 'verificado'], true);
    if (!$u['admin'] && !in_array('parceiro', $tiposPerfil, true)) {
        cf_erro(403, 'so_parceiro', 'Para publicar, marque "Parceiro" no seu perfil.');
    }

    $c = cf_post_campos($p, $u, $perfil, $confiavel);
    $hoje = cf_hoje();

    cf_limite('post:' . $u['id'], $confiavel ? 40 : 6, 86400);
    $q = $db->prepare('SELECT COUNT(*) FROM posts WHERE usuario_id = ? AND status IN (\'pendente\', \'aprovado\') AND (expira_em IS NULL OR expira_em >= ?)');
    $q->execute([$u['id'], $hoje]);
    if ((int) $q->fetchColumn() >= ($confiavel ? 200 : 12)) {
        cf_erro(400, 'muitos_posts', 'Você já tem muitos posts no ar. Remova algum antes de publicar outro.');
    }

    $id = 's' . bin2hex(random_bytes(8));
    $status = $confiavel ? 'aprovado' : 'pendente';
    $db->prepare('INSERT INTO posts (id, usuario_id, tipo, titulo, texto, autor_nome, areas, regiao, data, data_fim, hora, local, valor,
            link, link_rotulo, instagram, contato_whatsapp, contato_email, status, criado_em, publicado_em, expira_em, moderado_em, exige_drt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        ->execute([
            $id, $u['id'], $c['tipo'], $c['titulo'], $c['texto'], $c['autor_nome'], $c['areas'],
            $c['regiao'], $c['data'], $c['data_fim'], $c['hora'], $c['local'], $c['valor'],
            $c['link'], $c['link_rotulo'], $c['instagram'],
            $c['contato_whatsapp'], $c['contato_email'], $status, time(), $confiavel ? $hoje : null, $c['expira_em'], $confiavel ? time() : null, $c['exige_drt'],
        ]);
    cf_ok(['id' => $id, 'status' => $status]);
}

function cf_post_do_pedido(array $corpo, bool $incluirPapel = false): array
{
    $id = is_string($corpo['id'] ?? null) ? $corpo['id'] : (is_string($corpo['post_id'] ?? null) ? $corpo['post_id'] : '');
    if (!preg_match('/^s[a-f0-9]{16}$/', $id)) {
        cf_erro(404, 'post', 'Post não encontrado.');
    }
    $q = cf_db()->prepare('SELECT p.*, u.papel AS autor_papel FROM posts p JOIN usuarios u ON u.id = p.usuario_id WHERE p.id = ?');
    $q->execute([$id]);
    $post = $q->fetch();
    if (!$post || $post['status'] === 'removido') {
        cf_erro(404, 'post', 'Post não encontrado.');
    }
    return $post;
}

function rota_post_remover(): void
{
    $u = cf_usuario();
    $post = cf_post_do_pedido(cf_corpo());
    if ((int) $post['usuario_id'] !== $u['id'] && !$u['admin']) {
        cf_erro(403, 'nao_e_seu', 'Esse post não é seu.');
    }
    // O dono apaga de vez (junto com a lista de interessados)
    cf_db()->prepare('DELETE FROM posts WHERE id = ?')->execute([$post['id']]);
    cf_ok();
}

// Editar um post: só o dono (ou a administração). Post de parceiro comum volta para revisão,
// porque o texto aprovado mudou; os interessados continuam na lista.
function rota_post_editar(): void
{
    $u = cf_usuario();
    $corpo = cf_corpo();
    $db = cf_db();
    $post = cf_post_do_pedido($corpo);
    $p = $corpo['post'] ?? null;
    if (!is_array($p)) {
        cf_erro(400, 'invalido', 'Post inválido.');
    }
    $dono = (int) $post['usuario_id'] === $u['id'];
    if (!$dono && !$u['admin']) {
        cf_erro(403, 'nao_e_seu', 'Esse post não é seu.');
    }
    $perfil = cf_perfil_de((int) $post['usuario_id']);
    $confiavel = in_array($u['papel'], ['admin', 'verificado'], true);
    $c = cf_post_campos($p, $u, $perfil, $confiavel);
    cf_limite('editar:' . $u['id'], $confiavel ? 80 : 12, 86400);

    $hoje = cf_hoje();
    $status = $confiavel ? 'aprovado' : 'pendente';
    $publicado = $confiavel ? ($post['publicado_em'] ?: $hoje) : null;
    $db->prepare('UPDATE posts SET tipo = ?, titulo = ?, texto = ?, autor_nome = ?, areas = ?, regiao = ?, data = ?, data_fim = ?,
            hora = ?, local = ?, valor = ?, link = ?, link_rotulo = ?, instagram = ?, contato_whatsapp = ?, contato_email = ?,
            status = ?, motivo = NULL, publicado_em = ?, expira_em = ?, moderado_em = ?, editado_em = ?, exige_drt = ? WHERE id = ?')
        ->execute([
            $c['tipo'], $c['titulo'], $c['texto'], $c['autor_nome'], $c['areas'], $c['regiao'], $c['data'], $c['data_fim'],
            $c['hora'], $c['local'], $c['valor'], $c['link'], $c['link_rotulo'], $c['instagram'],
            $c['contato_whatsapp'], $c['contato_email'], $status, $publicado, $c['expira_em'],
            $confiavel ? time() : null, time(), $c['exige_drt'], $post['id'],
        ]);
    // Denúncias antigas eram sobre o texto anterior: a revisão começa de novo
    $db->prepare('UPDATE denuncias SET resolvida = 1 WHERE post_id = ?')->execute([$post['id']]);
    cf_ok(['id' => $post['id'], 'status' => $status]);
}

// Conta as aberturas de cada post. Guarda só o total: nada sobre quem viu.
function rota_posts_vistos(): void
{
    $corpo = cf_corpo();
    $ids = is_array($corpo['ids'] ?? null) ? $corpo['ids'] : [];
    $ids = array_values(array_unique(array_filter($ids, function ($id) {
        return is_string($id) && preg_match('/^s[a-f0-9]{16}$/', $id);
    })));
    $ids = array_slice($ids, 0, 60);
    if (!$ids) {
        cf_ok();
    }
    cf_limite('vistos:' . cf_visitante(), 60, 3600);
    $db = cf_db();
    $u = cf_usuario(false);
    $q = $db->prepare('UPDATE posts SET vistas = vistas + 1 WHERE id = ? AND status = \'aprovado\' AND usuario_id != ?');
    foreach ($ids as $id) {
        $q->execute([$id, $u ? $u['id'] : 0]);
    }
    cf_ok();
}

// O dono avisa que a vaga do post já foi preenchida (ou reabre): o post segue no Mural, sem aceitar novos interessados
function rota_post_preenchida(): void
{
    $u = cf_usuario();
    $corpo = cf_corpo();
    $post = cf_post_do_pedido($corpo);
    if ((int) $post['usuario_id'] !== $u['id'] && !$u['admin']) {
        cf_erro(403, 'nao_e_seu', 'Esse post não é seu.');
    }
    cf_db()->prepare('UPDATE posts SET preenchida = ? WHERE id = ?')->execute([!empty($corpo['preenchida']) ? 1 : 0, $post['id']]);
    cf_ok();
}

function rota_meus_posts(): void
{
    $u = cf_usuario();
    $q = cf_db()->prepare('SELECT p.*, u.papel AS autor_papel,
            (SELECT COUNT(*) FROM interesses i WHERE i.post_id = p.id' . cf_sem_bloqueio('i.usuario_id', $u['id']) . ') AS n_interessados
        FROM posts p JOIN usuarios u ON u.id = p.usuario_id
        WHERE p.usuario_id = ? AND p.status != \'removido\' ORDER BY p.criado_em DESC LIMIT 100');
    $q->execute([$u['id']]);
    $posts = [];
    foreach ($q->fetchAll() as $p) {
        $s = cf_post_saida($p, true);
        $s['interessados'] = (int) $p['n_interessados'];
        $s['vistas'] = (int) ($p['vistas'] ?? 0);
        $posts[] = $s;
    }
    cf_ok(['posts' => $posts]);
}

function rota_interessados(): void
{
    $u = cf_usuario();
    $post = cf_post_do_pedido(['id' => $_GET['id'] ?? '']);
    if ((int) $post['usuario_id'] !== $u['id'] && !$u['admin']) {
        cf_erro(403, 'nao_e_seu', 'Esse post não é seu.');
    }
    $q = cf_db()->prepare('SELECT i.*, u.nome AS u_nome, CASE WHEN u.email_oculto = 1 THEN \'\' ELSE u.email END AS u_email, pf.nome AS p_nome, pf.cidade AS p_cidade, pf.uf AS p_uf, pf.linkedin AS p_linkedin, pf.instagram AS p_instagram, pf.drt AS drt, pf.drt_uf AS drt_uf, pf.drt_categoria AS drt_categoria
        FROM interesses i JOIN usuarios u ON u.id = i.usuario_id LEFT JOIN perfis pf ON pf.usuario_id = u.id
        WHERE i.post_id = ? AND u.papel != \'bloqueado\'' . cf_sem_bloqueio('i.usuario_id', (int) $post['usuario_id']) . ' ORDER BY i.criado_em DESC LIMIT 500');
    $q->execute([$post['id']]);
    $lista = [];
    foreach ($q->fetchAll() as $i) {
        $lista[] = [
            'usuario_id' => (int) $i['usuario_id'],
            'nome' => $i['p_nome'] ?: $i['u_nome'],
            'cidade' => trim(($i['p_cidade'] ?: '') . ($i['p_uf'] ? ', ' . $i['p_uf'] : ''), ', '),
            'mensagem' => $i['mensagem'],
            'whatsapp' => $i['whatsapp'] ?: null,
            'email' => $i['com_email'] && $i['u_email'] !== '' ? $i['u_email'] : null,
            // Links públicos do perfil de quem se interessou, para o anunciante conhecer o trabalho da pessoa
            'linkedin' => ($i['p_linkedin'] ?? '') ?: null,
            'instagram' => ($i['p_instagram'] ?? '') ?: null,
            'drt' => cf_drt_saida($i),
            'valor_proposto' => ($i['valor_proposto'] ?? '') ?: null,
            'quando' => (int) $i['criado_em'],
        ];
    }
    cf_ok(['post' => ['id' => $post['id'], 'titulo' => $post['titulo'], 'vaga_id' => !empty($post['vaga_id']) ? (int) $post['vaga_id'] : null,
        'preenchida' => !empty($post['preenchida'])], 'interessados' => $lista]);
}

function rota_interesse(): void
{
    $u = cf_usuario();
    $corpo = cf_corpo();
    $post = cf_post_do_pedido($corpo);
    if ($post['status'] !== 'aprovado' || cf_post_escondido($post, $u)) {
        cf_erro(404, 'post', 'Esse post não está mais no ar.');
    }
    if ((int) $post['usuario_id'] === $u['id']) {
        cf_erro(400, 'proprio', 'Esse post é seu.');
    }
    if (!empty($post['preenchida'])) {
        cf_erro(400, 'preenchida', 'Esta vaga já foi preenchida.');
    }
    if (!empty($post['exige_drt'])) {
        $meu = cf_perfil_de($u['id']);
        if (!$meu || ($meu['drt'] ?? '') === '') {
            cf_erro(400, 'sem_drt', 'Esta vaga exige registro profissional (DRT/SRTE). Cadastre o seu número em Meu perfil e tente de novo.');
        }
    }
    cf_limite('interesse:' . $u['id'], 60, 3600);
    cf_db()->prepare('INSERT INTO interesses (post_id, usuario_id, mensagem, whatsapp, com_email, criado_em, valor_proposto) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (post_id, usuario_id) DO UPDATE SET mensagem = excluded.mensagem, whatsapp = excluded.whatsapp, com_email = excluded.com_email,
            valor_proposto = excluded.valor_proposto')
        ->execute([$post['id'], $u['id'], cf_txt($corpo['mensagem'] ?? '', 500), cf_whats($corpo['whatsapp'] ?? ''),
            !empty($corpo['com_email']) ? 1 : 0, time(), cf_linha($corpo['valor_proposto'] ?? '', 30)]);
    cf_ok();
}

function rota_interesse_remover(): void
{
    $u = cf_usuario();
    $post = cf_post_do_pedido(cf_corpo());
    cf_db()->prepare('DELETE FROM interesses WHERE post_id = ? AND usuario_id = ?')->execute([$post['id'], $u['id']]);
    cf_ok();
}

function rota_denuncia(): void
{
    $u = cf_usuario();
    $corpo = cf_corpo();
    $post = cf_post_do_pedido($corpo);
    cf_limite('denuncia:' . $u['id'], 20, 86400);
    $db = cf_db();
    $db->prepare('INSERT INTO denuncias (post_id, usuario_id, motivo, criado_em) VALUES (?, ?, ?, ?)
        ON CONFLICT (post_id, usuario_id) DO UPDATE SET motivo = excluded.motivo')
        ->execute([$post['id'], $u['id'], cf_txt($corpo['motivo'] ?? '', 300), time()]);
    // Três denúncias de pessoas diferentes tiram o post do ar até a administração olhar
    $q = $db->prepare('SELECT COUNT(*) FROM denuncias WHERE post_id = ? AND resolvida = 0');
    $q->execute([$post['id']]);
    if ((int) $q->fetchColumn() >= 3 && $post['status'] === 'aprovado' && $post['autor_papel'] !== 'admin') {
        $db->prepare('UPDATE posts SET status = \'pendente\', motivo = \'Denunciado: aguardando revisão\' WHERE id = ?')->execute([$post['id']]);
    }
    cf_ok();
}

// ================================================================ rede de contatos

function cf_cartao(array $linha): array
{
    $funcoes = cf_json($linha['funcoes'], []);
    return [
        'id' => (int) $linha['usuario_id'],
        'nome' => $linha['nome'],
        'foto' => $linha['foto'] ?? '',
        'cidade' => $linha['cidade'],
        'uf' => $linha['uf'],
        'tipos' => cf_json($linha['tipos'], []),
        'areas' => cf_json($linha['areas'], []),
        'funcoes' => $funcoes ? $funcoes : new stdClass(),
        'sobre' => $linha['sobre'],
        'verificado' => in_array($linha['papel'] ?? '', ['admin', 'verificado'], true),
        'reputacao' => cf_reputacao((int) $linha['usuario_id']),
        'linkedin' => ($linha['linkedin'] ?? '') ?: null,
        'instagram' => ($linha['instagram'] ?? '') ?: null,
        'drt' => cf_drt_saida($linha),
    ];
}

function rota_membros(): void
{
    $u = cf_usuario();
    cf_limite('membros:' . $u['id'], 300, 3600);
    $db = cf_db();
    $busca = cf_chave(cf_linha($_GET['q'] ?? '', 60));
    $area = in_array($_GET['area'] ?? '', CF_AREAS, true) ? $_GET['area'] : '';
    $tipo = in_array($_GET['tipo'] ?? '', ['freela', 'parceiro'], true) ? $_GET['tipo'] : '';
    $uf = in_array($_GET['uf'] ?? '', CF_UFS, true) ? $_GET['uf'] : '';
    $soDrt = !empty($_GET['drt']);

    $relacoes = [];
    $q = $db->prepare('SELECT * FROM contatos WHERE de_id = ? OR para_id = ?');
    $q->execute([$u['id'], $u['id']]);
    foreach ($q->fetchAll() as $c) {
        $outro = (int) $c['de_id'] === $u['id'] ? (int) $c['para_id'] : (int) $c['de_id'];
        if ($c['status'] === 'aceito') {
            $relacoes[$outro] = 'contato';
        } elseif ($c['status'] === 'pendente') {
            $relacoes[$outro] = (int) $c['de_id'] === $u['id'] ? 'pedido_enviado' : 'pedido_recebido';
        } else {
            $relacoes[$outro] = (int) $c['de_id'] === $u['id'] ? 'pedido_enviado' : 'nenhum';
        }
    }

    $sql = 'SELECT pf.*, us.foto, us.papel FROM perfis pf JOIN usuarios us ON us.id = pf.usuario_id
        WHERE pf.visivel = 1 AND us.papel != \'bloqueado\' AND pf.usuario_id != ?' . cf_sem_bloqueio('pf.usuario_id', $u['id']) . '
        AND (us.papel = \'admin\' OR (SELECT COUNT(*) FROM pessoa_denuncias d WHERE d.para_id = us.id AND d.resolvida = 0) < ' . CF_DENUNCIAS_PESSOA . ')';
    $args = [$u['id']];
    if ($uf !== '') {
        $sql .= ' AND pf.uf = ?';
        $args[] = $uf;
    }
    if ($soDrt) {
        $sql .= ' AND pf.drt != \'\'';
    }
    $sql .= ' ORDER BY pf.atualizado_em DESC LIMIT 2000';
    $q = $db->prepare($sql);
    $q->execute($args);
    $saida = [];
    $total = 0;
    foreach ($q->fetchAll() as $linha) {
        $areas = cf_json($linha['areas'], []);
        $tipos = cf_json($linha['tipos'], []);
        if ($area !== '' && !in_array($area, $areas, true)) {
            continue;
        }
        if ($tipo !== '' && !in_array($tipo, $tipos, true)) {
            continue;
        }
        if ($busca !== '') {
            $funcoes = cf_json($linha['funcoes'], []);
            $palheiro = cf_chave($linha['nome'] . ' ' . $linha['cidade'] . ' ' . (($linha['drt'] ?? '') !== '' ? 'drt srte ' : '') . implode(' ', array_merge([], ...array_values(array_filter($funcoes, 'is_array')))));
            $achou = true;
            foreach (explode(' ', $busca) as $termo) {
                if ($termo !== '' && mb_strpos($palheiro, $termo) === false) {
                    $achou = false;
                    break;
                }
            }
            if (!$achou) {
                continue;
            }
        }
        $total++;
        if (count($saida) < 60) {
            $cartao = cf_cartao($linha);
            $cartao['relacao'] = $relacoes[(int) $linha['usuario_id']] ?? 'nenhum';
            $saida[] = $cartao;
        }
    }
    cf_ok(['membros' => $saida, 'total' => $total]);
}

function rota_contatos(): void
{
    $u = cf_usuario();
    $db = cf_db();
    $q = $db->prepare('SELECT c.*, pf.*, us.foto, us.papel, CASE WHEN us.email_oculto = 1 THEN \'\' ELSE us.email END AS u_email, us.nome AS u_nome, c.id AS contato_id, c.status AS c_status
        FROM contatos c
        JOIN usuarios us ON us.id = CASE WHEN c.de_id = ? THEN c.para_id ELSE c.de_id END
        LEFT JOIN perfis pf ON pf.usuario_id = us.id
        WHERE (c.de_id = ? OR c.para_id = ?) AND us.papel != \'bloqueado\'' . cf_sem_bloqueio('us.id', $u['id']) . ' ORDER BY c.criado_em DESC LIMIT 500');
    $q->execute([$u['id'], $u['id'], $u['id']]);
    $recebidos = [];
    $enviados = [];
    $aceitos = [];
    foreach ($q->fetchAll() as $c) {
        $meu = (int) $c['de_id'] === $u['id'];
        $outroId = $meu ? (int) $c['para_id'] : (int) $c['de_id'];
        $cartao = [
            'id' => $outroId,
            'nome' => ($c['nome'] ?? '') !== '' && $c['nome'] !== null ? $c['nome'] : $c['u_nome'],
            'foto' => $c['foto'] ?? '',
            'cidade' => $c['cidade'] ?? '',
            'uf' => $c['uf'] ?? '',
            'tipos' => cf_json($c['tipos'] ?? '[]', []),
            'areas' => cf_json($c['areas'] ?? '[]', []),
            'funcoes' => cf_json($c['funcoes'] ?? '{}', []) ?: new stdClass(),
            'sobre' => $c['sobre'] ?? '',
            'verificado' => in_array($c['papel'], ['admin', 'verificado'], true),
            'reputacao' => cf_reputacao($outroId),
            'linkedin' => ($c['linkedin'] ?? '') ?: null,
            'instagram' => ($c['instagram'] ?? '') ?: null,
            'drt' => cf_drt_saida($c),
        ];
        $item = ['contato_id' => (int) $c['contato_id'], 'membro' => $cartao, 'mensagem' => $c['mensagem'], 'quando' => (int) $c['criado_em']];
        if ($c['c_status'] === 'aceito') {
            // Só depois de aceito cada um vê o contato do outro
            $item['whatsapp'] = ($c['whatsapp'] ?? '') ?: null;
            $item['email'] = !empty($c['mostrar_email']) && $c['u_email'] !== '' ? $c['u_email'] : null;
            $aceitos[] = $item;
        } elseif ($c['c_status'] === 'pendente') {
            if ($meu) {
                $enviados[] = $item;
            } else {
                $recebidos[] = $item;
            }
        } elseif ($meu) {
            // Recusado: quem pediu continua vendo como "aguardando" (não avisamos a recusa)
            $enviados[] = $item;
        }
    }
    cf_ok(['recebidos' => $recebidos, 'enviados' => $enviados, 'aceitos' => $aceitos]);
}

function rota_contato_pedir(): void
{
    $u = cf_usuario();
    $corpo = cf_corpo();
    $db = cf_db();
    $para = (int) ($corpo['para'] ?? 0);
    if ($para <= 0 || $para === $u['id']) {
        cf_erro(400, 'invalido', 'Pedido inválido.');
    }
    if (cf_bloqueei($u['id'], $para)) {
        cf_erro(400, 'voce_bloqueou', 'Você bloqueou esta pessoa. Desbloqueie para pedir o contato.');
    }
    $alvo = cf_perfil_de($para);
    if (!$alvo || !$alvo['visivel'] || cf_bloqueei($para, $u['id'])) {
        cf_erro(404, 'membro', 'Essa pessoa não está mais na rede.');
    }
    $meu = cf_perfil_de($u['id']);
    if (!$meu || $meu['nome'] === '') {
        cf_erro(400, 'sem_perfil', 'Preencha seu nome no perfil antes de pedir um contato.');
    }
    $mensagem = cf_txt($corpo['mensagem'] ?? '', 300);

    // A outra pessoa já tinha pedido: vira contato na hora
    $q = $db->prepare('SELECT * FROM contatos WHERE de_id = ? AND para_id = ?');
    $q->execute([$para, $u['id']]);
    $inverso = $q->fetch();
    if ($inverso && $inverso['status'] === 'aceito') {
        cf_ok(['status' => 'aceito']);
    }
    if ($inverso && $inverso['status'] === 'pendente') {
        $db->prepare('UPDATE contatos SET status = \'aceito\', respondido_em = ? WHERE id = ?')->execute([time(), $inverso['id']]);
        cf_ok(['status' => 'aceito']);
    }

    $q->execute([$u['id'], $para]);
    $existente = $q->fetch();
    if ($existente) {
        if ($existente['status'] === 'recusado' && time() - (int) $existente['respondido_em'] > 30 * 86400) {
            cf_limite('contato:' . $u['id'], 20, 86400);
            $db->prepare('UPDATE contatos SET status = \'pendente\', mensagem = ?, criado_em = ?, respondido_em = NULL WHERE id = ?')
                ->execute([$mensagem, time(), $existente['id']]);
        }
        cf_ok(['status' => $existente['status'] === 'aceito' ? 'aceito' : 'pendente']);
    }
    cf_limite('contato:' . $u['id'], 20, 86400);
    $db->prepare('INSERT INTO contatos (de_id, para_id, status, mensagem, criado_em) VALUES (?, ?, \'pendente\', ?, ?)')
        ->execute([$u['id'], $para, $mensagem, time()]);
    cf_ok(['status' => 'pendente']);
}

function rota_contato_responder(): void
{
    $u = cf_usuario();
    $corpo = cf_corpo();
    $q = cf_db()->prepare('UPDATE contatos SET status = ?, respondido_em = ? WHERE id = ? AND para_id = ? AND status = \'pendente\'' . cf_sem_bloqueio('contatos.de_id', $u['id']));
    $q->execute([!empty($corpo['aceitar']) ? 'aceito' : 'recusado', time(), (int) ($corpo['id'] ?? 0), $u['id']]);
    if ($q->rowCount() === 0) {
        cf_erro(404, 'pedido', 'Pedido não encontrado.');
    }
    cf_ok();
}

function rota_contato_remover(): void
{
    $u = cf_usuario();
    $corpo = cf_corpo();
    // Quem pediu pode cancelar; depois de aceito, qualquer um dos dois desfaz
    cf_db()->prepare('DELETE FROM contatos WHERE id = ? AND (de_id = ? OR (para_id = ? AND status = \'aceito\'))')
        ->execute([(int) ($corpo['id'] ?? 0), $u['id'], $u['id']]);
    cf_ok();
}

// ================================================================ administração

// Conta uma exibição ("v") ou um toque ("c") de um patrocinador da tela de abertura.
// Não pede conta e não guarda quem foi: soma no total do dia daquela marca.
function rota_patro_evento(): void
{
    cf_limite('patro:' . cf_visitante(), 600, 3600);
    $corpo = cf_corpo();
    $id = strtolower(cf_linha($corpo['id'] ?? '', 40));
    $tipo = ($corpo['tipo'] ?? '') === 'c' ? 'c' : 'v';
    if (!isset(cf_patrocinadores()[$id])) {
        cf_erro(404, 'patrocinador', 'Patrocinador não encontrado.');
    }
    $db = cf_db();
    $dia = cf_hoje();
    $db->prepare('INSERT OR IGNORE INTO patro_dias (patro, dia, vistas, cliques) VALUES (?, ?, 0, 0)')->execute([$id, $dia]);
    $db->prepare('UPDATE patro_dias SET vistas = vistas + ?, cliques = cliques + ? WHERE patro = ? AND dia = ?')
        ->execute([$tipo === 'v' ? 1 : 0, $tipo === 'c' ? 1 : 0, $id, $dia]);
    cf_ok();
}

// ================================================================ pedidos de patrocínio

// Pedido de proposta enviado pela página "Anuncie": a marca, o que interessa e o contato.
// Não pede conta. Nada vai ao ar: o pedido só chega à administração para ser cotado.
function rota_patro_pedido(): void
{
    $corpo = cf_corpo(4 * 1024 * 1024);
    // Campo escondido: quem preenche é robô. Responde como se tivesse dado certo.
    if (cf_linha($corpo['site_web'] ?? '', 200) !== '') {
        cf_ok(['id' => 'ok']);
    }
    $empresa = cf_linha($corpo['empresa'] ?? '', 80);
    $contato = cf_linha($corpo['contato'] ?? '', 80);
    $whatsapp = cf_whats($corpo['whatsapp'] ?? '');
    $email = cf_email($corpo['email'] ?? '');
    if (mb_strlen($empresa) < 2) {
        cf_erro(400, 'empresa', 'Escreva o nome da marca ou da empresa.');
    }
    if ($whatsapp === '' && $email === '') {
        cf_erro(400, 'contato', 'Deixe um WhatsApp ou um e-mail para receber a proposta.');
    }
    if (($corpo['aceite'] ?? false) !== true) {
        cf_erro(400, 'aceite', 'Confirme que podemos usar o contato para enviar a proposta.');
    }
    $i = is_array($corpo['interesse'] ?? null) ? $corpo['interesse'] : [];
    // Público: todas as áreas ou algumas; onde: Nacional (nenhuma região) ou até 2 das 3 regiões
    $publico = in_array($i['publico'] ?? '', ['area', 'uf'], true) ? 'area' : 'todos';
    $areas = $publico === 'area' ? array_slice(cf_lista($i['areas'] ?? [], CF_AREAS), 0, 12) : [];
    $regioes = cf_lista($i['regioes'] ?? [], CF_REGIOES);
    $interesse = [
        'lotes' => cf_lista($i['lotes'] ?? [], CF_LOTES),
        'publico' => $areas ? 'area' : 'todos',
        'areas' => $areas,
        'regioes' => count($regioes) === count(CF_REGIOES) ? [] : $regioes,
        'periodo' => in_array($i['periodo'] ?? '', CF_PERIODOS, true) ? $i['periodo'] : 'nao_sei',
        'inicio' => cf_data($i['inicio'] ?? '') ?? '',
    ];
    $cor = (is_string($corpo['cor'] ?? null) && preg_match('/^#[0-9a-fA-F]{6}$/', $corpo['cor'])) ? strtolower($corpo['cor']) : '';
    $logo = cf_imagem($corpo['logo'] ?? '', 1024 * 1024);
    $arte = cf_imagem($corpo['arte'] ?? '', 2 * 1024 * 1024);

    cf_limite('pedido:' . cf_visitante(), 5, 86400);
    $db = cf_db();
    $dir = cf_pasta_pedidos();
    $id = bin2hex(random_bytes(8));
    $nomeLogo = '';
    $nomeArte = '';
    if ($logo) {
        $nomeLogo = $id . '-logo.' . $logo[1];
        if (@file_put_contents($dir . '/' . $nomeLogo, $logo[0]) === false) {
            cf_erro(500, 'interno', 'Não foi possível guardar a imagem. Tente de novo.');
        }
    }
    if ($arte) {
        $nomeArte = $id . '-arte.' . $arte[1];
        if (@file_put_contents($dir . '/' . $nomeArte, $arte[0]) === false) {
            cf_erro(500, 'interno', 'Não foi possível guardar a imagem. Tente de novo.');
        }
    }
    $db->prepare('INSERT INTO patro_pedidos (id, empresa, contato, whatsapp, email, site, interesse, frase, cor, mensagem, logo, arte, status, criado_em)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, \'novo\', ?)')->execute([
        $id, $empresa, $contato, $whatsapp, $email, cf_url($corpo['site'] ?? '') ?? '',
        json_encode($interesse, JSON_UNESCAPED_UNICODE), cf_linha($corpo['frase'] ?? '', 90), $cor,
        cf_txt($corpo['mensagem'] ?? '', 800), $nomeLogo, $nomeArte, time(),
    ]);
    cf_ok(['id' => $id]);
}

function cf_pedido_publico(array $p): array
{
    return [
        'id' => $p['id'], 'empresa' => $p['empresa'], 'contato' => $p['contato'], 'whatsapp' => $p['whatsapp'],
        'email' => $p['email'], 'site' => $p['site'], 'interesse' => cf_json($p['interesse'], []),
        'frase' => $p['frase'], 'cor' => $p['cor'], 'mensagem' => $p['mensagem'],
        'tem_logo' => $p['logo'] !== '', 'tem_arte' => $p['arte'] !== '',
        'status' => $p['status'], 'criado_em' => (int) $p['criado_em'],
        'respondido_em' => $p['respondido_em'] !== null ? (int) $p['respondido_em'] : null,
    ];
}

function rota_admin_pedidos(): void
{
    cf_admin();
    $arquivados = ($_GET['arquivados'] ?? '') === '1';
    $q = cf_db()->query('SELECT * FROM patro_pedidos WHERE status ' . ($arquivados ? '= \'arquivado\'' : '!= \'arquivado\'') . '
        ORDER BY (status = \'novo\') DESC, criado_em DESC LIMIT 200');
    cf_ok(['pedidos' => array_map('cf_pedido_publico', $q->fetchAll())]);
}

// Muda a situação do pedido (novo, respondido, arquivado) ou apaga, com o logo e a arte
function rota_admin_pedido(): void
{
    cf_admin();
    $corpo = cf_corpo();
    $id = is_string($corpo['id'] ?? null) && preg_match('/^[a-f0-9]{16}$/', $corpo['id']) ? $corpo['id'] : '';
    $db = cf_db();
    $q = $db->prepare('SELECT * FROM patro_pedidos WHERE id = ?');
    $q->execute([$id]);
    $p = $q->fetch();
    if (!$p) {
        cf_erro(404, 'pedido', 'Pedido não encontrado.');
    }
    if (($corpo['apagar'] ?? false) === true) {
        $dir = cf_pasta_pedidos();
        foreach ([$p['logo'], $p['arte']] as $arquivo) {
            if ($arquivo !== '' && preg_match('/^[a-f0-9]{16}-(logo|arte)\.(png|jpg|webp)$/', $arquivo)) {
                @unlink($dir . '/' . $arquivo);
            }
        }
        $db->prepare('DELETE FROM patro_pedidos WHERE id = ?')->execute([$id]);
        cf_ok();
    }
    $status = $corpo['status'] ?? '';
    if (!in_array($status, ['novo', 'respondido', 'arquivado'], true)) {
        cf_erro(400, 'invalido', 'Pedido inválido.');
    }
    $db->prepare('UPDATE patro_pedidos SET status = ?, respondido_em = ? WHERE id = ?')
        ->execute([$status, $status === 'respondido' ? time() : $p['respondido_em'], $id]);
    cf_ok();
}

// O logo ou a arte de um pedido, como data URL (a imagem não fica no site público)
function rota_admin_pedido_imagem(): void
{
    cf_admin();
    $id = is_string($_GET['id'] ?? null) && preg_match('/^[a-f0-9]{16}$/', $_GET['id']) ? $_GET['id'] : '';
    $tipo = ($_GET['tipo'] ?? '') === 'arte' ? 'arte' : 'logo';
    $q = cf_db()->prepare('SELECT ' . $tipo . ' FROM patro_pedidos WHERE id = ?');
    $q->execute([$id]);
    $arquivo = (string) $q->fetchColumn();
    if ($arquivo === '' || !preg_match('/^[a-f0-9]{16}-(logo|arte)\.(png|jpg|webp)$/', $arquivo, $m)) {
        cf_erro(404, 'imagem', 'Imagem não encontrada.');
    }
    $bytes = @file_get_contents(cf_pasta_pedidos() . '/' . $arquivo);
    if ($bytes === false) {
        cf_erro(404, 'imagem', 'Imagem não encontrada.');
    }
    $mime = ['png' => 'image/png', 'jpg' => 'image/jpeg', 'webp' => 'image/webp'][$m[2]];
    cf_ok(['imagem' => 'data:' . $mime . ';base64,' . base64_encode($bytes)]);
}

// Relatório para o patrocinador: exibições e toques de hoje, dos últimos 7 e 30 dias e do total
function rota_admin_patrocinio(): void
{
    cf_admin();
    $db = cf_db();
    $nomes = cf_patrocinadores();
    $hoje = cf_hoje();
    $linhas = $db->query('SELECT patro, dia, vistas, cliques FROM patro_dias ORDER BY patro')->fetchAll(PDO::FETCH_ASSOC);
    $soma = [];
    foreach ($linhas as $l) {
        $id = (string) $l['patro'];
        if (!isset($soma[$id])) {
            $soma[$id] = ['id' => $id, 'nome' => $nomes[$id] ?? $id, 'no_ar' => isset($nomes[$id]),
                'hoje' => [0, 0], 'd7' => [0, 0], 'd30' => [0, 0], 'total' => [0, 0], 'desde' => (string) $l['dia']];
        }
        $v = (int) $l['vistas'];
        $c = (int) $l['cliques'];
        $dia = (string) $l['dia'];
        $soma[$id]['total'][0] += $v;
        $soma[$id]['total'][1] += $c;
        if ($dia < $soma[$id]['desde']) {
            $soma[$id]['desde'] = $dia;
        }
        if ($dia === $hoje) {
            $soma[$id]['hoje'] = [$v, $c];
        }
        if ($dia > cf_mais_dias($hoje, -7)) {
            $soma[$id]['d7'][0] += $v;
            $soma[$id]['d7'][1] += $c;
        }
        if ($dia > cf_mais_dias($hoje, -30)) {
            $soma[$id]['d30'][0] += $v;
            $soma[$id]['d30'][1] += $c;
        }
    }
    foreach ($nomes as $id => $nome) {
        if (!isset($soma[$id])) {
            $soma[$id] = ['id' => $id, 'nome' => $nome, 'no_ar' => true, 'hoje' => [0, 0], 'd7' => [0, 0], 'd30' => [0, 0], 'total' => [0, 0], 'desde' => null];
        }
    }
    cf_ok(['patrocinadores' => array_values($soma)]);
}

function rota_admin_resumo(): void
{
    cf_admin();
    $db = cf_db();
    $um = function (string $sql) use ($db): int {
        return (int) $db->query($sql)->fetchColumn();
    };
    cf_ok([
        'usuarios' => $um('SELECT COUNT(*) FROM usuarios'),
        'perfis' => $um('SELECT COUNT(*) FROM perfis'),
        'na_rede' => $um('SELECT COUNT(*) FROM perfis WHERE visivel = 1'),
        'parceiros' => $um('SELECT COUNT(*) FROM perfis WHERE tipos LIKE \'%"parceiro"%\''),
        'posts_no_ar' => $um('SELECT COUNT(*) FROM posts WHERE status = \'aprovado\' AND (expira_em IS NULL OR expira_em >= \'' . cf_hoje() . '\')'),
        'pendentes' => $um('SELECT COUNT(*) FROM posts WHERE status = \'pendente\''),
        'denuncias' => $um('SELECT COUNT(DISTINCT post_id) FROM denuncias WHERE resolvida = 0') + cf_pessoas_denunciadas(),
        'interesses' => $um('SELECT COUNT(*) FROM interesses'),
        'contatos' => $um('SELECT COUNT(*) FROM contatos WHERE status = \'aceito\''),
        'ativos_7d' => $um('SELECT COUNT(*) FROM usuarios WHERE visto_em > ' . (time() - 7 * 86400)),
        'pedidos_novos' => $um('SELECT COUNT(*) FROM patro_pedidos WHERE status = \'novo\''),
    ]);
}

function rota_admin_pendentes(): void
{
    cf_admin();
    $q = cf_db()->query('SELECT p.*, u.papel AS autor_papel, u.email AS autor_email, u.nome AS autor_conta
        FROM posts p JOIN usuarios u ON u.id = p.usuario_id WHERE p.status = \'pendente\' ORDER BY p.criado_em ASC LIMIT 100');
    $posts = [];
    foreach ($q->fetchAll() as $p) {
        $s = cf_post_saida($p, true);
        $s['autor_email'] = $p['autor_email'];
        $s['autor_conta'] = $p['autor_conta'];
        $posts[] = $s;
    }
    cf_ok(['posts' => $posts]);
}

function rota_admin_moderar(): void
{
    cf_admin();
    $corpo = cf_corpo();
    $post = cf_post_do_pedido($corpo);
    $acao = $corpo['acao'] ?? '';
    $motivo = cf_linha($corpo['motivo'] ?? '', 200) ?: null;
    $db = cf_db();
    if ($acao === 'aprovar') {
        $db->prepare('UPDATE posts SET status = \'aprovado\', motivo = NULL, moderado_em = ?, publicado_em = COALESCE(publicado_em, ?) WHERE id = ?')
            ->execute([time(), cf_hoje(), $post['id']]);
    } elseif ($acao === 'rejeitar') {
        $db->prepare('UPDATE posts SET status = \'rejeitado\', motivo = ?, moderado_em = ? WHERE id = ?')
            ->execute([$motivo ?: 'Fora das regras do Mural', time(), $post['id']]);
    } else {
        cf_erro(400, 'acao', 'Ação desconhecida.');
    }
    $db->prepare('UPDATE denuncias SET resolvida = 1 WHERE post_id = ?')->execute([$post['id']]);
    cf_ok();
}

function rota_admin_denuncias(): void
{
    cf_admin();
    $db = cf_db();
    $q = $db->query('SELECT d.post_id, d.motivo, d.criado_em, u.nome AS quem, p.titulo, p.status, p.autor_nome, p.texto, p.tipo
        FROM denuncias d JOIN posts p ON p.id = d.post_id JOIN usuarios u ON u.id = d.usuario_id
        WHERE d.resolvida = 0 ORDER BY d.criado_em DESC LIMIT 300');
    $porPost = [];
    foreach ($q->fetchAll() as $d) {
        $id = $d['post_id'];
        if (!isset($porPost[$id])) {
            $porPost[$id] = ['post_id' => $id, 'titulo' => $d['titulo'], 'texto' => $d['texto'], 'tipo' => $d['tipo'],
                'autor' => $d['autor_nome'], 'status' => $d['status'], 'denuncias' => []];
        }
        $porPost[$id]['denuncias'][] = ['quem' => $d['quem'], 'motivo' => $d['motivo'], 'quando' => (int) $d['criado_em']];
    }
    cf_ok(['denuncias' => array_values($porPost)]);
}

function rota_admin_denuncia_resolver(): void
{
    cf_admin();
    $post = cf_post_do_pedido(cf_corpo());
    cf_db()->prepare('UPDATE denuncias SET resolvida = 1 WHERE post_id = ?')->execute([$post['id']]);
    cf_ok();
}

// Relatório das funções escritas nos perfis (o app separa as que ainda não estão na lista oficial)
function rota_admin_funcoes(): void
{
    cf_admin();
    $contagem = [];
    $q = cf_db()->query('SELECT funcoes FROM perfis LIMIT 20000');
    foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $bruto) {
        foreach (cf_json($bruto, []) as $area => $lista) {
            if (!in_array($area, CF_AREAS, true) || !is_array($lista)) {
                continue;
            }
            foreach ($lista as $nome) {
                if (!is_string($nome) || $nome === '') {
                    continue;
                }
                $k = $area . '|' . cf_chave($nome);
                if (!isset($contagem[$k])) {
                    $contagem[$k] = ['area' => $area, 'nome' => $nome, 'n' => 0];
                }
                $contagem[$k]['n']++;
            }
        }
    }
    $lista = array_values($contagem);
    usort($lista, function ($a, $b) {
        return $b['n'] <=> $a['n'] ?: strcmp($a['nome'], $b['nome']);
    });
    cf_ok(['funcoes' => array_slice($lista, 0, 1000)]);
}

function rota_admin_usuarios(): void
{
    cf_admin();
    $busca = '%' . str_replace(['%', '_'], '', cf_linha($_GET['q'] ?? '', 60)) . '%';
    $q = cf_db()->prepare('SELECT u.id, u.nome, u.email, u.papel, u.criado_em, u.visto_em, pf.tipos, pf.cidade, pf.uf,
            (SELECT COUNT(*) FROM posts p WHERE p.usuario_id = u.id AND p.status != \'removido\') AS n_posts
        FROM usuarios u LEFT JOIN perfis pf ON pf.usuario_id = u.id
        WHERE u.nome LIKE ? OR u.email LIKE ? OR pf.nome LIKE ? ORDER BY u.visto_em DESC LIMIT 60');
    $q->execute([$busca, $busca, $busca]);
    $lista = [];
    foreach ($q->fetchAll() as $u) {
        $lista[] = [
            'id' => (int) $u['id'], 'nome' => $u['nome'], 'email' => $u['email'], 'papel' => $u['papel'],
            'tipos' => cf_json($u['tipos'] ?? '[]', []),
            'cidade' => trim(($u['cidade'] ?? '') . (!empty($u['uf']) ? ', ' . $u['uf'] : ''), ', '),
            'posts' => (int) $u['n_posts'], 'criado_em' => (int) $u['criado_em'], 'visto_em' => (int) $u['visto_em'],
        ];
    }
    cf_ok(['usuarios' => $lista]);
}

function rota_admin_usuario(): void
{
    $eu = cf_admin();
    $corpo = cf_corpo();
    $id = (int) ($corpo['id'] ?? 0);
    $papel = $corpo['papel'] ?? '';
    if (!in_array($papel, ['usuario', 'verificado', 'bloqueado'], true) || $id === $eu['id']) {
        cf_erro(400, 'invalido', 'Pedido inválido.');
    }
    $db = cf_db();
    $q = $db->prepare('UPDATE usuarios SET papel = ? WHERE id = ? AND papel != \'admin\'');
    $q->execute([$papel, $id]);
    if ($q->rowCount() === 0) {
        cf_erro(404, 'usuario', 'Conta não encontrada.');
    }
    if ($papel === 'bloqueado') {
        $db->prepare('DELETE FROM sessoes WHERE usuario_id = ?')->execute([$id]);
        cf_resolver_denuncias_da_pessoa($id);
    }
    cf_ok();
}
