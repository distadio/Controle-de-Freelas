<?php
// Controle & Freela: comentários nos posts do Mural e contratação pelo app
// (convite de trabalho, resposta, cobrança, pagamento informado e avaliação).
// Carregado por index.php; usa as funções de base.php.

if (!defined('CF_API')) {
    http_response_code(403);
    exit;
}

// Versão 4 do banco: comentários, trabalhos (contratação) e avaliações.
function cf_migrar_v4(PDO $db): void
{
    $db->beginTransaction();
    $db->exec('CREATE TABLE IF NOT EXISTS comentarios (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
        usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        texto TEXT NOT NULL,
        oculto INTEGER NOT NULL DEFAULT 0,
        criado_em INTEGER NOT NULL
    )');
    $db->exec('CREATE INDEX IF NOT EXISTS comentarios_post ON comentarios (post_id, criado_em)');
    $db->exec('CREATE TABLE IF NOT EXISTS comentario_denuncias (
        comentario_id INTEGER NOT NULL REFERENCES comentarios(id) ON DELETE CASCADE,
        usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        criado_em INTEGER NOT NULL,
        PRIMARY KEY (comentario_id, usuario_id)
    )');
    $db->exec('CREATE TABLE IF NOT EXISTS jobs (
        id TEXT PRIMARY KEY,
        de_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        para_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        titulo TEXT NOT NULL,
        descricao TEXT NOT NULL DEFAULT \'\',
        data TEXT NOT NULL,
        data_fim TEXT,
        hora_inicio TEXT,
        hora_fim TEXT,
        local TEXT,
        valor REAL NOT NULL DEFAULT 0,
        vencimento TEXT,
        status TEXT NOT NULL DEFAULT \'convite\',
        motivo TEXT,
        cobranca_msg TEXT,
        cobranca_pix TEXT,
        cobrado_em INTEGER,
        pago_informado_em INTEGER,
        recebido_em INTEGER,
        criado_em INTEGER NOT NULL,
        respondido_em INTEGER
    )');
    $db->exec('CREATE INDEX IF NOT EXISTS jobs_de ON jobs (de_id, criado_em)');
    $db->exec('CREATE INDEX IF NOT EXISTS jobs_para ON jobs (para_id, criado_em)');
    $db->exec('CREATE TABLE IF NOT EXISTS avaliacoes (
        job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
        de_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        para_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        nota INTEGER NOT NULL,
        comentario TEXT NOT NULL DEFAULT \'\',
        criado_em INTEGER NOT NULL,
        PRIMARY KEY (job_id, de_id)
    )');
    $db->exec('CREATE INDEX IF NOT EXISTS avaliacoes_para ON avaliacoes (para_id)');
    $db->exec('PRAGMA user_version = 4');
    $db->commit();
}

// Versão 5: links do LinkedIn e do Instagram no perfil.
function cf_migrar_v5(PDO $db): void
{
    $db->beginTransaction();
    $db->exec('ALTER TABLE perfis ADD COLUMN linkedin TEXT NOT NULL DEFAULT \'\'');
    $db->exec('ALTER TABLE perfis ADD COLUMN instagram TEXT NOT NULL DEFAULT \'\'');
    $db->exec('PRAGMA user_version = 5');
    $db->commit();
}

// Link de rede social do perfil. Aceita o endereço completo ou só o nome de usuário (com ou sem @)
// e devolve sempre um endereço https do próprio site da rede. '' = vazio; null = inválido.
function cf_rede_social($valor, string $rede): ?string
{
    $v = trim(is_string($valor) ? $valor : '');
    if ($v === '') {
        return '';
    }
    $dominio = $rede === 'linkedin' ? 'linkedin.com' : 'instagram.com';
    if (preg_match('#^(https?://)?([a-z0-9-]+\.)*' . preg_quote($dominio, '#') . '/#i', $v)) {
        $caminho = (string) parse_url(preg_match('#^https?://#i', $v) ? $v : 'https://' . $v, PHP_URL_PATH);
        $caminho = trim($caminho, '/');
    } else {
        $caminho = ltrim($v, '@');
        if ($rede === 'linkedin') {
            $caminho = 'in/' . $caminho;
        }
    }
    // Só letras, números e os sinais que essas redes usam em nomes de usuário e de empresa
    if ($caminho === '' || strlen($caminho) > 120 || !preg_match('#^[A-Za-z0-9._%/-]+$#', $caminho) || strpos($caminho, '..') !== false) {
        return null;
    }
    if ($rede === 'linkedin' && !preg_match('#^(in|company|school)/[^/]+$#', $caminho)) {
        return null;
    }
    if ($rede === 'instagram' && strpos($caminho, '/') !== false) {
        return null;
    }
    return 'https://www.' . $dominio . '/' . $caminho;
}

// Nome que aparece para os outros: o do perfil, ou o da conta
function cf_nome_publico(int $usuarioId): string
{
    $q = cf_db()->prepare('SELECT COALESCE(NULLIF(p.nome, \'\'), u.nome) FROM usuarios u LEFT JOIN perfis p ON p.usuario_id = u.id WHERE u.id = ?');
    $q->execute([$usuarioId]);
    return (string) $q->fetchColumn();
}

// Média e quantidade das avaliações recebidas (null se ainda não tem nenhuma)
function cf_reputacao(int $usuarioId): ?array
{
    $q = cf_db()->prepare('SELECT COUNT(*) AS n, AVG(nota) AS media FROM avaliacoes WHERE para_id = ?');
    $q->execute([$usuarioId]);
    $r = $q->fetch();
    $n = (int) ($r['n'] ?? 0);
    return $n > 0 ? ['media' => round((float) $r['media'], 1), 'n' => $n] : null;
}

// ================================================================ comentários

function rota_comentarios(): void
{
    $post = cf_post_do_pedido(['id' => $_GET['id'] ?? '']);
    if ($post['status'] !== 'aprovado') {
        cf_erro(404, 'post', 'Post não encontrado.');
    }
    $u = cf_usuario(false);
    $q = cf_db()->prepare('SELECT c.id, c.texto, c.criado_em, c.usuario_id, us.papel,
            COALESCE(NULLIF(pf.nome, \'\'), us.nome) AS nome
        FROM comentarios c JOIN usuarios us ON us.id = c.usuario_id LEFT JOIN perfis pf ON pf.usuario_id = us.id
        WHERE c.post_id = ? AND c.oculto = 0 AND us.papel != \'bloqueado\' ORDER BY c.criado_em ASC LIMIT 200');
    $q->execute([$post['id']]);
    $lista = [];
    foreach ($q->fetchAll() as $c) {
        $meu = $u && (int) $c['usuario_id'] === $u['id'];
        $lista[] = [
            'id' => (int) $c['id'],
            'nome' => $c['nome'],
            'texto' => $c['texto'],
            'quando' => (int) $c['criado_em'],
            'autor_do_post' => (int) $c['usuario_id'] === (int) $post['usuario_id'],
            'verificado' => in_array($c['papel'], ['admin', 'verificado'], true),
            'meu' => (bool) $meu,
            // Quem escreveu, o dono do post e a administração podem apagar
            'pode_apagar' => (bool) ($u && ($meu || (int) $post['usuario_id'] === $u['id'] || $u['admin'])),
        ];
    }
    cf_ok(['comentarios' => $lista]);
}

function rota_comentario(): void
{
    $u = cf_usuario();
    $corpo = cf_corpo();
    $post = cf_post_do_pedido($corpo);
    if ($post['status'] !== 'aprovado') {
        cf_erro(404, 'post', 'Post não encontrado.');
    }
    $texto = cf_txt($corpo['texto'] ?? '', 500);
    if (mb_strlen($texto) < 2) {
        cf_erro(400, 'texto', 'Escreva o comentário.');
    }
    cf_limite('comentario:' . $u['id'], 30, 86400);
    $db = cf_db();
    // O mesmo texto duas vezes seguidas no mesmo post: provavelmente toque duplo
    $q = $db->prepare('SELECT texto FROM comentarios WHERE post_id = ? AND usuario_id = ? ORDER BY id DESC LIMIT 1');
    $q->execute([$post['id'], $u['id']]);
    if ($q->fetchColumn() === $texto) {
        cf_ok(['repetido' => true]);
    }
    $db->prepare('INSERT INTO comentarios (post_id, usuario_id, texto, criado_em) VALUES (?, ?, ?, ?)')
        ->execute([$post['id'], $u['id'], $texto, time()]);
    cf_ok(['id' => (int) $db->lastInsertId()]);
}

function cf_comentario_do_pedido(array $corpo): array
{
    $id = (int) ($corpo['id'] ?? 0);
    $q = cf_db()->prepare('SELECT c.*, p.usuario_id AS dono_do_post FROM comentarios c JOIN posts p ON p.id = c.post_id WHERE c.id = ?');
    $q->execute([$id]);
    $c = $q->fetch();
    if (!$c) {
        cf_erro(404, 'comentario', 'Comentário não encontrado.');
    }
    return $c;
}

function rota_comentario_remover(): void
{
    $u = cf_usuario();
    $c = cf_comentario_do_pedido(cf_corpo());
    if ((int) $c['usuario_id'] !== $u['id'] && (int) $c['dono_do_post'] !== $u['id'] && !$u['admin']) {
        cf_erro(403, 'nao_e_seu', 'Você não pode apagar esse comentário.');
    }
    cf_db()->prepare('DELETE FROM comentarios WHERE id = ?')->execute([$c['id']]);
    cf_ok();
}

function rota_comentario_denunciar(): void
{
    $u = cf_usuario();
    $c = cf_comentario_do_pedido(cf_corpo());
    cf_limite('denuncia:' . $u['id'], 20, 86400);
    $db = cf_db();
    $db->prepare('INSERT OR IGNORE INTO comentario_denuncias (comentario_id, usuario_id, criado_em) VALUES (?, ?, ?)')
        ->execute([$c['id'], $u['id'], time()]);
    // Três denúncias de pessoas diferentes escondem o comentário até a administração olhar
    $q = $db->prepare('SELECT COUNT(*) FROM comentario_denuncias WHERE comentario_id = ?');
    $q->execute([$c['id']]);
    if ((int) $q->fetchColumn() >= 3) {
        $db->prepare('UPDATE comentarios SET oculto = 1 WHERE id = ?')->execute([$c['id']]);
    }
    cf_ok();
}

function rota_admin_comentarios(): void
{
    cf_admin();
    $q = cf_db()->query('SELECT c.id, c.texto, c.oculto, c.criado_em, p.titulo, us.nome, us.email,
            (SELECT COUNT(*) FROM comentario_denuncias d WHERE d.comentario_id = c.id) AS n
        FROM comentarios c JOIN posts p ON p.id = c.post_id JOIN usuarios us ON us.id = c.usuario_id
        WHERE EXISTS (SELECT 1 FROM comentario_denuncias d WHERE d.comentario_id = c.id)
        ORDER BY c.oculto DESC, n DESC, c.criado_em DESC LIMIT 200');
    $lista = [];
    foreach ($q->fetchAll() as $c) {
        $lista[] = ['id' => (int) $c['id'], 'texto' => $c['texto'], 'oculto' => (bool) $c['oculto'], 'quando' => (int) $c['criado_em'],
            'post' => $c['titulo'], 'autor' => $c['nome'], 'autor_email' => $c['email'], 'denuncias' => (int) $c['n']];
    }
    cf_ok(['comentarios' => $lista]);
}

// Administração: libera (zera as denúncias) ou apaga um comentário denunciado
function rota_admin_comentario(): void
{
    cf_admin();
    $corpo = cf_corpo();
    $c = cf_comentario_do_pedido($corpo);
    $db = cf_db();
    if (($corpo['acao'] ?? '') === 'liberar') {
        $db->prepare('DELETE FROM comentario_denuncias WHERE comentario_id = ?')->execute([$c['id']]);
        $db->prepare('UPDATE comentarios SET oculto = 0 WHERE id = ?')->execute([$c['id']]);
    } else {
        $db->prepare('DELETE FROM comentarios WHERE id = ?')->execute([$c['id']]);
    }
    cf_ok();
}

// ================================================================ contratação (trabalhos)

const CF_JOB_ABERTOS = ['convite', 'aceito', 'cobrado', 'pago_informado'];

function cf_job_saida(array $j, int $euId): array
{
    $souContratante = (int) $j['de_id'] === $euId;
    return [
        'id' => $j['id'],
        'papel' => $souContratante ? 'contratante' : 'freela',
        'outro' => [
            'id' => $souContratante ? (int) $j['para_id'] : (int) $j['de_id'],
            'nome' => $j['outro_nome'] ?? '',
            'foto' => $j['outro_foto'] ?? '',
        ],
        'titulo' => $j['titulo'],
        'descricao' => $j['descricao'],
        'data' => $j['data'],
        'data_fim' => $j['data_fim'],
        'hora_inicio' => $j['hora_inicio'],
        'hora_fim' => $j['hora_fim'],
        'local' => $j['local'],
        'valor' => (float) $j['valor'],
        'vencimento' => $j['vencimento'],
        'status' => $j['status'],
        'motivo' => $j['motivo'],
        'cobranca_msg' => $j['cobranca_msg'],
        'cobranca_pix' => $j['cobranca_pix'],
        'cobrado_em' => $j['cobrado_em'] ? (int) $j['cobrado_em'] : null,
        'pago_informado_em' => $j['pago_informado_em'] ? (int) $j['pago_informado_em'] : null,
        'recebido_em' => $j['recebido_em'] ? (int) $j['recebido_em'] : null,
        'criado_em' => (int) $j['criado_em'],
        'minha_nota' => isset($j['minha_nota']) && $j['minha_nota'] !== null ? (int) $j['minha_nota'] : null,
        'nota_recebida' => isset($j['nota_recebida']) && $j['nota_recebida'] !== null ? (int) $j['nota_recebida'] : null,
    ];
}

function cf_job_do_pedido(array $corpo, array $u): array
{
    $id = is_string($corpo['id'] ?? null) ? $corpo['id'] : '';
    if (!preg_match('/^j[a-f0-9]{16}$/', $id)) {
        cf_erro(404, 'job', 'Trabalho não encontrado.');
    }
    $q = cf_db()->prepare('SELECT * FROM jobs WHERE id = ? AND (de_id = ? OR para_id = ?)');
    $q->execute([$id, $u['id'], $u['id']]);
    $j = $q->fetch();
    if (!$j) {
        cf_erro(404, 'job', 'Trabalho não encontrado.');
    }
    return $j;
}

function cf_job_mudar(string $id, array $campos): void
{
    $sets = implode(', ', array_map(function ($c) { return $c . ' = ?'; }, array_keys($campos)));
    $valores = array_values($campos);
    $valores[] = $id;
    cf_db()->prepare('UPDATE jobs SET ' . $sets . ' WHERE id = ?')->execute($valores);
}

function rota_jobs(): void
{
    $u = cf_usuario();
    $q = cf_db()->prepare('SELECT j.*, us.foto AS outro_foto, COALESCE(NULLIF(pf.nome, \'\'), us.nome) AS outro_nome,
            (SELECT nota FROM avaliacoes a WHERE a.job_id = j.id AND a.de_id = ?) AS minha_nota,
            (SELECT nota FROM avaliacoes a WHERE a.job_id = j.id AND a.para_id = ?) AS nota_recebida
        FROM jobs j
        JOIN usuarios us ON us.id = CASE WHEN j.de_id = ? THEN j.para_id ELSE j.de_id END
        LEFT JOIN perfis pf ON pf.usuario_id = us.id
        WHERE (j.de_id = ? OR j.para_id = ?) ORDER BY j.data DESC, j.criado_em DESC LIMIT 300');
    $q->execute([$u['id'], $u['id'], $u['id'], $u['id'], $u['id']]);
    $jobs = [];
    foreach ($q->fetchAll() as $j) {
        $jobs[] = cf_job_saida($j, $u['id']);
    }
    cf_ok(['jobs' => $jobs]);
}

// Convite de trabalho: só para quem já é contato aceito na Rede (não chega convite de desconhecido)
function rota_job_convidar(): void
{
    $u = cf_usuario();
    $corpo = cf_corpo();
    $para = (int) ($corpo['para'] ?? 0);
    $j = is_array($corpo['job'] ?? null) ? $corpo['job'] : [];
    $db = cf_db();
    $q = $db->prepare('SELECT 1 FROM contatos c JOIN usuarios us ON us.id = ? WHERE c.status = \'aceito\' AND us.papel != \'bloqueado\'
        AND ((c.de_id = ? AND c.para_id = ?) OR (c.de_id = ? AND c.para_id = ?))');
    $q->execute([$para, $u['id'], $para, $para, $u['id']]);
    if ($para === $u['id'] || !$q->fetchColumn()) {
        cf_erro(403, 'nao_e_contato', 'Só dá para convidar quem já é seu contato na Rede.');
    }
    $titulo = cf_linha($j['titulo'] ?? '', 90);
    if (mb_strlen($titulo) < 3) {
        cf_erro(400, 'titulo', 'Diga qual é o trabalho.');
    }
    $data = cf_data($j['data'] ?? null);
    if ($data === null) {
        cf_erro(400, 'data', 'Informe a data do trabalho.');
    }
    if ($data < cf_mais_dias(cf_hoje(), -1)) {
        cf_erro(400, 'data', 'Essa data já passou.');
    }
    $dataFim = cf_data($j['data_fim'] ?? null);
    if ($dataFim !== null && $dataFim <= $data) {
        $dataFim = null;
    }
    $valor = round((float) ($j['valor'] ?? 0), 2);
    if ($valor < 0 || $valor > 1000000) {
        cf_erro(400, 'valor', 'Valor inválido.');
    }
    $vencimento = cf_data($j['vencimento'] ?? null);
    cf_limite('job:' . $u['id'], 30, 86400);
    $id = 'j' . bin2hex(random_bytes(8));
    $db->prepare('INSERT INTO jobs (id, de_id, para_id, titulo, descricao, data, data_fim, hora_inicio, hora_fim, local, valor, vencimento, status, criado_em)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, \'convite\', ?)')
        ->execute([$id, $u['id'], $para, $titulo, cf_txt($j['descricao'] ?? '', 800), $data, $dataFim,
            cf_hora($j['hora_inicio'] ?? null), cf_hora($j['hora_fim'] ?? null), cf_linha($j['local'] ?? '', 100) ?: null,
            $valor, $vencimento, time()]);
    cf_ok(['id' => $id]);
}

// O freela aceita ou recusa o convite
function rota_job_responder(): void
{
    $u = cf_usuario();
    $corpo = cf_corpo();
    $j = cf_job_do_pedido($corpo, $u);
    if ((int) $j['para_id'] !== $u['id'] || $j['status'] !== 'convite') {
        cf_erro(400, 'estado', 'Esse convite não está mais aguardando resposta.');
    }
    $aceitar = !empty($corpo['aceitar']);
    cf_job_mudar($j['id'], [
        'status' => $aceitar ? 'aceito' : 'recusado',
        'motivo' => $aceitar ? null : (cf_linha($corpo['motivo'] ?? '', 200) ?: null),
        'respondido_em' => time(),
    ]);
    cf_ok(['status' => $aceitar ? 'aceito' : 'recusado']);
}

// Qualquer um dos dois desiste antes do pagamento (o outro vê quem cancelou e o motivo)
function rota_job_cancelar(): void
{
    $u = cf_usuario();
    $corpo = cf_corpo();
    $j = cf_job_do_pedido($corpo, $u);
    if (!in_array($j['status'], ['convite', 'aceito', 'cobrado'], true)) {
        cf_erro(400, 'estado', 'Esse trabalho não pode mais ser cancelado.');
    }
    $quem = (int) $j['de_id'] === $u['id'] ? 'Cancelado pelo contratante' : 'Cancelado pelo freela';
    $motivo = cf_linha($corpo['motivo'] ?? '', 200);
    cf_job_mudar($j['id'], ['status' => 'cancelado', 'motivo' => $motivo !== '' ? $quem . ': ' . $motivo : $quem, 'respondido_em' => time()]);
    cf_ok();
}

// O freela entrega a cobrança ao contratante, com mensagem e PIX copia e cola (opcionais)
function rota_job_cobrar(): void
{
    $u = cf_usuario();
    $corpo = cf_corpo();
    $j = cf_job_do_pedido($corpo, $u);
    if ((int) $j['para_id'] !== $u['id'] || !in_array($j['status'], ['aceito', 'cobrado'], true)) {
        cf_erro(400, 'estado', 'Só dá para cobrar um trabalho aceito e ainda não pago.');
    }
    $pix = trim((string) ($corpo['pix'] ?? ''));
    // PIX copia e cola: texto do padrão do Banco Central, sem espaços nas pontas
    if ($pix !== '' && (strlen($pix) > 600 || !preg_match('/^000201[\x20-\x7E]+6304[0-9A-F]{4}$/', $pix))) {
        cf_erro(400, 'pix', 'O PIX copia e cola não parece válido.');
    }
    cf_job_mudar($j['id'], [
        'status' => 'cobrado',
        'cobranca_msg' => cf_txt($corpo['mensagem'] ?? '', 500) ?: null,
        'cobranca_pix' => $pix !== '' ? $pix : null,
        'cobrado_em' => time(),
    ]);
    cf_ok();
}

// O contratante avisa que pagou; o trabalho só fica "pago" quando o freela confirma que recebeu
function rota_job_pagar(): void
{
    $u = cf_usuario();
    $j = cf_job_do_pedido(cf_corpo(), $u);
    if ((int) $j['de_id'] !== $u['id'] || !in_array($j['status'], ['aceito', 'cobrado'], true)) {
        cf_erro(400, 'estado', 'Esse trabalho não está aguardando pagamento.');
    }
    cf_job_mudar($j['id'], ['status' => 'pago_informado', 'pago_informado_em' => time()]);
    cf_ok();
}

// O freela confirma que o dinheiro entrou (ou diz que ainda não entrou)
function rota_job_receber(): void
{
    $u = cf_usuario();
    $corpo = cf_corpo();
    $j = cf_job_do_pedido($corpo, $u);
    if ((int) $j['para_id'] !== $u['id'] || !in_array($j['status'], ['aceito', 'cobrado', 'pago_informado'], true)) {
        cf_erro(400, 'estado', 'Esse trabalho não está aguardando confirmação.');
    }
    if (array_key_exists('recebeu', $corpo) && empty($corpo['recebeu'])) {
        // Não entrou: volta a constar como cobrado
        cf_job_mudar($j['id'], ['status' => $j['cobrado_em'] ? 'cobrado' : 'aceito', 'pago_informado_em' => null]);
        cf_ok(['status' => $j['cobrado_em'] ? 'cobrado' : 'aceito']);
    }
    cf_job_mudar($j['id'], ['status' => 'pago', 'recebido_em' => time()]);
    cf_ok(['status' => 'pago']);
}

// Avaliação: depois da data do trabalho, cada lado dá uma nota de 1 a 5 ao outro (uma por trabalho)
function rota_job_avaliar(): void
{
    $u = cf_usuario();
    $corpo = cf_corpo();
    $j = cf_job_do_pedido($corpo, $u);
    if (!in_array($j['status'], ['aceito', 'cobrado', 'pago_informado', 'pago'], true) || $j['data'] > cf_hoje()) {
        cf_erro(400, 'estado', 'A avaliação abre depois que o trabalho acontece.');
    }
    $nota = (int) ($corpo['nota'] ?? 0);
    if ($nota < 1 || $nota > 5) {
        cf_erro(400, 'nota', 'Dê uma nota de 1 a 5.');
    }
    $para = (int) $j['de_id'] === $u['id'] ? (int) $j['para_id'] : (int) $j['de_id'];
    cf_db()->prepare('INSERT INTO avaliacoes (job_id, de_id, para_id, nota, comentario, criado_em) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT (job_id, de_id) DO UPDATE SET nota = excluded.nota, comentario = excluded.comentario')
        ->execute([$j['id'], $u['id'], $para, $nota, cf_txt($corpo['comentario'] ?? '', 300), time()]);
    cf_ok();
}

// Avaliações recebidas por um membro (nota, comentário e de que trabalho), para a ficha dele na Rede
function rota_avaliacoes(): void
{
    cf_usuario();
    $id = (int) ($_GET['id'] ?? 0);
    $q = cf_db()->prepare('SELECT a.nota, a.comentario, a.criado_em, j.de_id, a.de_id AS quem_id,
            COALESCE(NULLIF(pf.nome, \'\'), us.nome) AS quem
        FROM avaliacoes a JOIN jobs j ON j.id = a.job_id JOIN usuarios us ON us.id = a.de_id LEFT JOIN perfis pf ON pf.usuario_id = us.id
        WHERE a.para_id = ? AND us.papel != \'bloqueado\' ORDER BY a.criado_em DESC LIMIT 50');
    $q->execute([$id]);
    $lista = [];
    foreach ($q->fetchAll() as $a) {
        $lista[] = ['nota' => (int) $a['nota'], 'comentario' => $a['comentario'], 'quando' => (int) $a['criado_em'], 'quem' => $a['quem'],
            'como' => (int) $a['de_id'] === (int) $a['quem_id'] ? 'contratante' : 'freela'];
    }
    cf_ok(['reputacao' => cf_reputacao($id), 'avaliacoes' => $lista]);
}

// O que entra no sino: convites esperando resposta, cobranças a pagar e pagamentos a confirmar
function cf_avisos_jobs(int $usuarioId): int
{
    $q = cf_db()->prepare('SELECT COUNT(*) FROM jobs WHERE
        (para_id = ? AND status IN (\'convite\', \'pago_informado\')) OR (de_id = ? AND status = \'cobrado\')');
    $q->execute([$usuarioId, $usuarioId]);
    return (int) $q->fetchColumn();
}
