<?php
// Controle de Freelas: base do servidor (fases 2 e 3 do PRD: contas, posts, moderação e rede).
//
// Roda na hospedagem que já existe (PHP + SQLite), sem custo a mais. Os dados ficam FORA da
// pasta pública do site, porque a publicação (deploy) apaga a pasta do site a cada envio.
// Escrito para PHP 7.4 ou mais novo.

if (!defined('CF_API')) {
    http_response_code(404);
    exit;
}

const CF_VERSAO = 1;

// Mesmo "client id" do login do Google usado pelo app (é público por natureza).
const CF_CLIENT_ID = '542665329030-t7djtrtqqctm9soleiqg6nbiipvng7sr.apps.googleusercontent.com';
// O app das lojas (Android/iPhone) entra com outro "client id" do MESMO projeto do Google: todos
// começam pelo número do projeto, e só o dono do projeto consegue criar um.
const CF_CLIENT_IDS = '/^542665329030-[a-z0-9]{1,64}\\.apps\\.googleusercontent\\.com$/';

// Administradores: impressão digital (SHA-256) do e-mail em minúsculas. O e-mail não fica no código.
const CF_ADMINS = [
    '6dff5b63a824a97cee6ae4d914940db4e5df4883c3a98dfa4e07f9d828bcd952',
];

const CF_SESSAO_DIAS = 180;
const CF_POST_DIAS = 30; // validade de um post sem data de evento
const CF_POST_DIAS_MAX = 120;

const CF_AREAS = ['audio', 'iluminacao', 'video_led', 'palco', 'producao', 'artistas', 'foto_filmagem',
    'pos_producao', 'bar_alimentacao', 'seguranca', 'recepcao', 'logistica'];
const CF_CONTEUDOS = ['freelas', 'vagas', 'cursos', 'workshops', 'novidades'];
const CF_TIPOS_POST = ['curso', 'workshop', 'vaga', 'freela', 'novidade', 'comunicado'];
// Pedidos de patrocínio: os espaços e os períodos que a página "Anuncie" oferece
const CF_LOTES = ['master', 'tela', 'cartao', 'marca_dagua', 'rodape', 'fatura', 'post', 'pacote'];
const CF_PERIODOS = ['mes', 'trimestre', 'semestre', 'ano', 'nao_sei'];
// O Brasil em 3 regiões de patrocínio (nenhuma = Nacional). A mesma lista do app (patrocinioService).
const CF_REGIOES = ['sudeste', 'sul_centro_oeste', 'norte_nordeste'];
const CF_UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR',
    'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];

// ---------------------------------------------------------------- respostas

function cf_sair(array $dados, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($dados, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function cf_erro(int $status, string $codigo, string $mensagem): void
{
    cf_sair(['ok' => false, 'erro' => $codigo, 'mensagem' => $mensagem], $status);
}

function cf_ok(array $dados = []): void
{
    cf_sair(['ok' => true] + $dados);
}

// ---------------------------------------------------------------- ambiente

// Login de desenvolvimento: só no servidor embutido do PHP, na própria máquina, e com a
// variável ligada. Na hospedagem as três condições são falsas.
function cf_dev(): bool
{
    return getenv('CF_DEV_LOGIN') === '1'
        && PHP_SAPI === 'cli-server'
        && in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true);
}

function cf_cors(): void
{
    $origem = $_SERVER['HTTP_ORIGIN'] ?? '';
    // O site usa a mesma origem (não precisa de CORS). Estas são as origens do app de celular.
    $permitidas = ['capacitor://localhost', 'https://localhost', 'ionic://localhost'];
    if (cf_dev()) {
        $permitidas[] = 'http://localhost:5173';
        $permitidas[] = 'http://127.0.0.1:5173';
    }
    if ($origem !== '' && in_array($origem, $permitidas, true)) {
        header('Access-Control-Allow-Origin: ' . $origem);
        header('Vary: Origin');
        header('Access-Control-Allow-Headers: Content-Type, X-CF-Sessao');
        header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
        header('Access-Control-Max-Age: 600');
    }
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}

const CF_HTACCESS = "<IfModule mod_authz_core.c>\nRequire all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\nDeny from all\n</IfModule>\n";

// Pasta dos dados: de preferência fora da pasta pública. Devolve [caminho, número do local] ou null.
function cf_pasta_dados(): ?array
{
    static $achada = false;
    if ($achada !== false) {
        return $achada;
    }
    $candidatas = [];
    $env = getenv('CF_DADOS');
    $raiz = rtrim((string) ($_SERVER['DOCUMENT_ROOT'] ?? ''), '/');
    if (is_string($env) && $env !== '') {
        // Caminho relativo conta a partir da pasta acima da pública (nunca dentro dela)
        $candidatas[0] = ($env[0] === '/') ? $env : dirname($raiz !== '' ? $raiz : getcwd()) . '/' . $env;
    } else {
        if ($raiz !== '') {
            $candidatas[1] = dirname($raiz) . '/dados-controle-freelas';
            $candidatas[2] = $raiz . '/.dados-controle-freelas';
        }
    }
    foreach ($candidatas as $local => $pasta) {
        if (!@is_dir($pasta)) {
            @mkdir($pasta, 0700, true);
        }
        if (@is_dir($pasta) && @is_writable($pasta)) {
            if (!@file_exists($pasta . '/.htaccess')) {
                @file_put_contents($pasta . '/.htaccess', CF_HTACCESS);
            }
            if (!@file_exists($pasta . '/index.html')) {
                @file_put_contents($pasta . '/index.html', '');
            }
            return $achada = [$pasta, $local];
        }
    }
    return $achada = null;
}

function cf_tem_sqlite(): bool
{
    return class_exists('PDO') && in_array('sqlite', PDO::getAvailableDrivers(), true);
}

// Abre o banco; null quando o servidor não tem como guardar dados (o app então esconde as contas).
function cf_abrir_db(): ?PDO
{
    static $db = false;
    if ($db !== false) {
        return $db;
    }
    $pasta = cf_pasta_dados();
    if ($pasta === null || !cf_tem_sqlite()) {
        return $db = null;
    }
    try {
        $pdo = new PDO('sqlite:' . $pasta[0] . '/dados.sqlite');
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
        $pdo->exec('PRAGMA busy_timeout = 5000');
        $pdo->exec('PRAGMA journal_mode = WAL');
        $pdo->exec('PRAGMA foreign_keys = ON');
        cf_migrar($pdo);
        return $db = $pdo;
    } catch (Throwable $e) {
        error_log('controle-freelas: banco indisponível: ' . $e->getMessage());
        return $db = null;
    }
}

function cf_db(): PDO
{
    $db = cf_abrir_db();
    if ($db === null) {
        cf_erro(503, 'indisponivel', 'As contas ainda não estão disponíveis neste servidor.');
    }
    return $db;
}

function cf_migrar(PDO $db): void
{
    $versao = (int) $db->query('PRAGMA user_version')->fetchColumn();
    if ($versao < 1) {
        cf_migrar_v1($db);
    }
    if ($versao < 2) {
        cf_migrar_v2($db);
    }
    if ($versao < 3) {
        cf_migrar_v3($db);
    }
    if ($versao < 4) {
        cf_migrar_v4($db); // comentários e contratação (extras.php)
    }
    if ($versao < 5) {
        cf_migrar_v5($db); // LinkedIn e Instagram no perfil (extras.php)
    }
    if ($versao < 6) {
        cf_migrar_v6($db); // painel do contratante: eventos, escala e ocorrências (eventos.php)
    }
    if ($versao < 7) {
        cf_migrar_v7($db); // pedidos de patrocínio da página Anuncie
    }
    if ($versao < 8) {
        cf_migrar_v8($db); // registro profissional (DRT/SRTE) no perfil e vagas que exigem
    }
    if ($versao < 9) {
        cf_migrar_v9($db); // bloquear e denunciar pessoas (pessoas.php)
    }
    if ($versao < 10) {
        cf_migrar_v10($db); // entrar com a Apple (apple.php)
    }
}

// Versão 8: o registro profissional (DRT, hoje SRTE) de artistas, técnicos em espetáculos de diversões e
// radialistas no perfil, e a vaga que exige o registro.
function cf_migrar_v8(PDO $db): void
{
    $db->beginTransaction();
    $db->exec('ALTER TABLE perfis ADD COLUMN drt TEXT NOT NULL DEFAULT \'\'');
    $db->exec('ALTER TABLE perfis ADD COLUMN drt_uf TEXT NOT NULL DEFAULT \'\'');
    $db->exec('ALTER TABLE perfis ADD COLUMN drt_categoria TEXT NOT NULL DEFAULT \'\'');
    $db->exec('ALTER TABLE posts ADD COLUMN exige_drt INTEGER NOT NULL DEFAULT 0');
    $db->exec('PRAGMA user_version = 8');
    $db->commit();
}

// Número do registro profissional: só letras, números, ponto, barra e hífen ('' = vazio)
function cf_drt($v): string
{
    $v = strtoupper(preg_replace('/[^A-Za-z0-9.\/-]/', '', (string) $v));
    return substr($v, 0, 20);
}

const CF_DRT_CATEGORIAS = ['artista', 'tecnico', 'radialista'];

// O registro para mostrar: ['numero' => '12345', 'uf' => 'SP', 'categoria' => 'tecnico'] ou null
function cf_drt_saida(array $linha): ?array
{
    $n = $linha['drt'] ?? '';
    if ($n === '') {
        return null;
    }
    return ['numero' => $n, 'uf' => $linha['drt_uf'] ?? '', 'categoria' => $linha['drt_categoria'] ?? ''];
}

// Versão 3: posts podem ser editados (guarda quando) e contam aberturas (só o total).
function cf_migrar_v3(PDO $db): void
{
    $db->beginTransaction();
    $db->exec('ALTER TABLE posts ADD COLUMN editado_em INTEGER');
    $db->exec('ALTER TABLE posts ADD COLUMN vistas INTEGER NOT NULL DEFAULT 0');
    $db->exec('PRAGMA user_version = 3');
    $db->commit();
}

// Versão 7: pedidos de patrocínio enviados pela página "Anuncie" (a prévia com a marca).
// O logo e a arte ficam em arquivos na pasta dos dados, fora do site.
function cf_migrar_v7(PDO $db): void
{
    $db->beginTransaction();
    $db->exec('CREATE TABLE IF NOT EXISTS patro_pedidos (
        id TEXT PRIMARY KEY,
        empresa TEXT NOT NULL,
        contato TEXT NOT NULL DEFAULT \'\',
        whatsapp TEXT NOT NULL DEFAULT \'\',
        email TEXT NOT NULL DEFAULT \'\',
        site TEXT NOT NULL DEFAULT \'\',
        interesse TEXT NOT NULL DEFAULT \'{}\',
        frase TEXT NOT NULL DEFAULT \'\',
        cor TEXT NOT NULL DEFAULT \'\',
        mensagem TEXT NOT NULL DEFAULT \'\',
        logo TEXT NOT NULL DEFAULT \'\',
        arte TEXT NOT NULL DEFAULT \'\',
        status TEXT NOT NULL DEFAULT \'novo\',
        criado_em INTEGER NOT NULL,
        respondido_em INTEGER
    )');
    $db->exec('CREATE INDEX IF NOT EXISTS patro_pedidos_status ON patro_pedidos(status, criado_em)');
    $db->exec('PRAGMA user_version = 7');
    $db->commit();
}

// Pasta dos arquivos dos pedidos de patrocínio (logo e arte), dentro da pasta dos dados
function cf_pasta_pedidos(): string
{
    $pasta = cf_pasta_dados();
    if ($pasta === null) {
        cf_erro(503, 'indisponivel', 'O envio ainda não está disponível neste servidor.');
    }
    $dir = $pasta[0] . '/pedidos';
    if (!@is_dir($dir)) {
        @mkdir($dir, 0700, true);
        @file_put_contents($dir . '/.htaccess', CF_HTACCESS);
    }
    return $dir;
}

// Imagem enviada como data URL (PNG, JPEG ou WebP). Confere o conteúdo de verdade, não só o nome.
// Devolve [bytes, extensão] ou null.
function cf_imagem($v, int $maxBytes): ?array
{
    if (!is_string($v) || $v === '') {
        return null;
    }
    if (!preg_match('#^data:image/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$#', $v, $m)) {
        cf_erro(400, 'imagem', 'A imagem precisa ser PNG, JPG ou WebP.');
    }
    $bytes = base64_decode($m[2], true);
    if ($bytes === false || strlen($bytes) > $maxBytes) {
        cf_erro(413, 'imagem_grande', 'A imagem é grande demais.');
    }
    $info = @getimagesizefromstring($bytes);
    $tipos = [IMAGETYPE_PNG => 'png', IMAGETYPE_JPEG => 'jpg', IMAGETYPE_WEBP => 'webp'];
    if (!$info || !isset($tipos[$info[2]]) || $info[0] < 16 || $info[1] < 16 || $info[0] > 4000 || $info[1] > 4000) {
        cf_erro(400, 'imagem', 'Não foi possível ler a imagem. Tente outro arquivo PNG ou JPG.');
    }
    return [$bytes, $tipos[$info[2]]];
}

// Versão 2: contagem diária de exibições e toques de cada patrocinador da tela de abertura.
// Guarda só os totais do dia por marca: nada sobre quem viu.
function cf_migrar_v2(PDO $db): void
{
    $db->beginTransaction();
    $db->exec('CREATE TABLE IF NOT EXISTS patro_dias (
        patro TEXT NOT NULL,
        dia TEXT NOT NULL,
        vistas INTEGER NOT NULL DEFAULT 0,
        cliques INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (patro, dia)
    )');
    $db->exec('PRAGMA user_version = 2');
    $db->commit();
}

// Ids dos patrocinadores publicados (public/patrocinadores.json): só eles podem ser contados
function cf_patrocinadores(): array
{
    $arquivo = getenv('CF_PATROCINADORES');
    if (!is_string($arquivo) || $arquivo === '') {
        $arquivo = dirname(__DIR__, 2) . '/patrocinadores.json';
    }
    $bruto = is_file($arquivo) ? @file_get_contents($arquivo, false, null, 0, 262144) : false;
    $dados = is_string($bruto) ? json_decode($bruto, true) : null;
    $ids = [];
    foreach ((is_array($dados) && isset($dados['patrocinadores']) && is_array($dados['patrocinadores'])) ? $dados['patrocinadores'] : [] as $p) {
        if (is_array($p) && isset($p['id'], $p['nome']) && is_string($p['id']) && preg_match('/^[a-z0-9][a-z0-9-]{0,39}$/', strtolower($p['id']))) {
            $ids[strtolower($p['id'])] = is_string($p['nome']) ? $p['nome'] : $p['id'];
        }
    }
    return $ids;
}

function cf_migrar_v1(PDO $db): void
{
    $db->beginTransaction();
    $db->exec('CREATE TABLE IF NOT EXISTS usuarios (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        google_sub TEXT NOT NULL UNIQUE,
        email TEXT NOT NULL,
        nome TEXT NOT NULL DEFAULT \'\',
        foto TEXT NOT NULL DEFAULT \'\',
        papel TEXT NOT NULL DEFAULT \'usuario\',
        criado_em INTEGER NOT NULL,
        visto_em INTEGER NOT NULL
    )');
    $db->exec('CREATE TABLE IF NOT EXISTS sessoes (
        token_hash TEXT PRIMARY KEY,
        usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        criado_em INTEGER NOT NULL,
        visto_em INTEGER NOT NULL,
        expira_em INTEGER NOT NULL
    )');
    $db->exec('CREATE INDEX IF NOT EXISTS sessoes_usuario ON sessoes(usuario_id)');
    $db->exec('CREATE TABLE IF NOT EXISTS perfis (
        usuario_id INTEGER PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
        tipos TEXT NOT NULL DEFAULT \'[]\',
        nome TEXT NOT NULL DEFAULT \'\',
        cidade TEXT NOT NULL DEFAULT \'\',
        uf TEXT NOT NULL DEFAULT \'\',
        areas TEXT NOT NULL DEFAULT \'[]\',
        funcoes TEXT NOT NULL DEFAULT \'{}\',
        conteudos TEXT NOT NULL DEFAULT \'[]\',
        sobre TEXT NOT NULL DEFAULT \'\',
        whatsapp TEXT NOT NULL DEFAULT \'\',
        mostrar_email INTEGER NOT NULL DEFAULT 0,
        visivel INTEGER NOT NULL DEFAULT 0,
        atualizado_em INTEGER NOT NULL
    )');
    $db->exec('CREATE TABLE IF NOT EXISTS posts (
        id TEXT PRIMARY KEY,
        usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        tipo TEXT NOT NULL,
        titulo TEXT NOT NULL,
        texto TEXT NOT NULL,
        autor_nome TEXT NOT NULL,
        areas TEXT NOT NULL,
        regiao TEXT,
        data TEXT,
        data_fim TEXT,
        hora TEXT,
        local TEXT,
        valor TEXT,
        link TEXT,
        link_rotulo TEXT,
        instagram TEXT,
        contato_whatsapp TEXT,
        contato_email TEXT,
        status TEXT NOT NULL DEFAULT \'pendente\',
        motivo TEXT,
        criado_em INTEGER NOT NULL,
        publicado_em TEXT,
        expira_em TEXT,
        moderado_em INTEGER
    )');
    $db->exec('CREATE INDEX IF NOT EXISTS posts_status ON posts(status, expira_em)');
    $db->exec('CREATE INDEX IF NOT EXISTS posts_usuario ON posts(usuario_id)');
    $db->exec('CREATE TABLE IF NOT EXISTS interesses (
        post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
        usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        mensagem TEXT NOT NULL DEFAULT \'\',
        whatsapp TEXT NOT NULL DEFAULT \'\',
        com_email INTEGER NOT NULL DEFAULT 0,
        criado_em INTEGER NOT NULL,
        PRIMARY KEY (post_id, usuario_id)
    )');
    $db->exec('CREATE TABLE IF NOT EXISTS denuncias (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
        usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        motivo TEXT NOT NULL DEFAULT \'\',
        resolvida INTEGER NOT NULL DEFAULT 0,
        criado_em INTEGER NOT NULL,
        UNIQUE (post_id, usuario_id)
    )');
    $db->exec('CREATE TABLE IF NOT EXISTS contatos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        de_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        para_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        status TEXT NOT NULL DEFAULT \'pendente\',
        mensagem TEXT NOT NULL DEFAULT \'\',
        criado_em INTEGER NOT NULL,
        respondido_em INTEGER,
        UNIQUE (de_id, para_id)
    )');
    $db->exec('CREATE INDEX IF NOT EXISTS contatos_para ON contatos(para_id, status)');
    $db->exec('CREATE TABLE IF NOT EXISTS limites (
        chave TEXT NOT NULL,
        janela INTEGER NOT NULL,
        n INTEGER NOT NULL DEFAULT 0,
        criado_em INTEGER NOT NULL,
        PRIMARY KEY (chave, janela)
    )');
    $db->exec('PRAGMA user_version = 1');
    $db->commit();
}

// ---------------------------------------------------------------- entrada

function cf_corpo(int $max = 65536): array
{
    $bruto = file_get_contents('php://input', false, null, 0, $max + 1);
    if ($bruto === false || $bruto === '') {
        return [];
    }
    if (strlen($bruto) > $max) {
        cf_erro(413, 'grande_demais', 'O conteúdo enviado é grande demais.');
    }
    $dados = json_decode($bruto, true);
    if (!is_array($dados)) {
        cf_erro(400, 'invalido', 'Pedido inválido.');
    }
    return $dados;
}

// Texto de várias linhas, sem caracteres de controle
function cf_txt($v, int $max): string
{
    if (!is_string($v)) {
        return '';
    }
    if (!mb_check_encoding($v, 'UTF-8')) {
        return '';
    }
    $v = str_replace(["\r\n", "\r"], "\n", $v);
    $v = preg_replace('/[\x00-\x09\x0B-\x1F\x7F]/u', '', $v);
    $v = preg_replace("/\n{3,}/", "\n\n", (string) $v);
    return mb_substr(trim((string) $v), 0, $max);
}

// Texto de uma linha só
function cf_linha($v, int $max): string
{
    $v = cf_txt($v, $max * 2);
    $v = preg_replace('/\s+/u', ' ', $v);
    return mb_substr(trim((string) $v), 0, $max);
}

function cf_data($v): ?string
{
    if (!is_string($v) || !preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $v, $m)) {
        return null;
    }
    return checkdate((int) $m[2], (int) $m[3], (int) $m[1]) ? $v : null;
}

function cf_hora($v): ?string
{
    if (!is_string($v) || !preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $v)) {
        return null;
    }
    return $v;
}

function cf_url($v, int $max = 300): ?string
{
    if (!is_string($v)) {
        return null;
    }
    $v = trim($v);
    if ($v === '' || strlen($v) > $max || stripos($v, 'https://') !== 0) {
        return null;
    }
    if (preg_match('/[\s<>"\'`\\\\]/', $v) || filter_var($v, FILTER_VALIDATE_URL) === false) {
        return null;
    }
    return $v;
}

// WhatsApp: só os números, com DDD (10 a 13 dígitos; o app põe o 55 quando falta)
function cf_whats($v): string
{
    if (!is_string($v) && !is_int($v)) {
        return '';
    }
    $n = preg_replace('/\D+/', '', (string) $v);
    $tam = strlen((string) $n);
    return ($tam >= 10 && $tam <= 13) ? (string) $n : '';
}

function cf_email($v): string
{
    if (!is_string($v)) {
        return '';
    }
    $v = trim($v);
    return (strlen($v) <= 120 && filter_var($v, FILTER_VALIDATE_EMAIL) !== false) ? $v : '';
}

function cf_lista($v, array $permitidos): array
{
    if (!is_array($v)) {
        return [];
    }
    $saida = [];
    foreach ($v as $item) {
        if (is_string($item) && in_array($item, $permitidos, true) && !in_array($item, $saida, true)) {
            $saida[] = $item;
        }
    }
    return $saida;
}

function cf_json($texto, $padrao)
{
    $v = json_decode((string) $texto, true);
    return is_array($v) ? $v : $padrao;
}

function cf_hoje(): string
{
    return date('Y-m-d');
}

function cf_mais_dias(string $data, int $dias): string
{
    // O sinal vai explícito: "+-7 day" é lido de formas diferentes conforme a versão do PHP
    return date('Y-m-d', strtotime($data . ' ' . ($dias < 0 ? '-' : '+') . abs($dias) . ' day'));
}

// ---------------------------------------------------------------- limites de uso

// Identificador do visitante que não guarda o IP: muda a cada dia.
function cf_visitante(): string
{
    return substr(hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '?') . '|' . date('Y-m-d')), 0, 16);
}

function cf_limite(string $chave, int $max, int $segundos): void
{
    $db = cf_db();
    $agora = time();
    $janela = intdiv($agora, $segundos);
    $db->prepare('INSERT INTO limites (chave, janela, n, criado_em) VALUES (?, ?, 1, ?)
        ON CONFLICT (chave, janela) DO UPDATE SET n = n + 1')->execute([$chave, $janela, $agora]);
    $q = $db->prepare('SELECT n FROM limites WHERE chave = ? AND janela = ?');
    $q->execute([$chave, $janela]);
    if ((int) $q->fetchColumn() > $max) {
        cf_erro(429, 'muitos_pedidos', 'Muitas tentativas em pouco tempo. Espere um pouco e tente de novo.');
    }
    if (random_int(1, 40) === 1) {
        $db->prepare('DELETE FROM limites WHERE criado_em < ?')->execute([$agora - 3 * 86400]);
        $db->prepare('DELETE FROM sessoes WHERE expira_em < ?')->execute([$agora]);
    }
}

// ---------------------------------------------------------------- sessão

function cf_token_enviado(): string
{
    $t = $_SERVER['HTTP_X_CF_SESSAO'] ?? '';
    return (is_string($t) && preg_match('/^[a-f0-9]{64}$/', $t)) ? $t : '';
}

function cf_eh_admin_email(string $email): bool
{
    $email = strtolower(trim($email));
    if (cf_dev() && $email === 'admin@dev.local') {
        return true;
    }
    return in_array(hash('sha256', $email), CF_ADMINS, true);
}

// Texto sem acentos e em minúsculas, para comparar e buscar
function cf_chave(string $texto): string
{
    $texto = mb_strtolower($texto, 'UTF-8');
    $de = ['á', 'à', 'â', 'ã', 'ä', 'é', 'è', 'ê', 'ë', 'í', 'ì', 'î', 'ï', 'ó', 'ò', 'ô', 'õ', 'ö', 'ú', 'ù', 'û', 'ü', 'ç', 'ñ'];
    $para = ['a', 'a', 'a', 'a', 'a', 'e', 'e', 'e', 'e', 'i', 'i', 'i', 'i', 'o', 'o', 'o', 'o', 'o', 'u', 'u', 'u', 'u', 'c', 'n'];
    return trim((string) preg_replace('/\s+/u', ' ', str_replace($de, $para, $texto)));
}

// Usuário da sessão. $obrigatorio = false devolve null para visitante.
function cf_usuario(bool $obrigatorio = true): ?array
{
    static $cache = false;
    if ($cache === false) {
        $cache = null;
        $token = cf_token_enviado();
        if ($token !== '') {
            $db = cf_db();
            $q = $db->prepare('SELECT u.*, s.visto_em AS sessao_vista FROM sessoes s
                JOIN usuarios u ON u.id = s.usuario_id WHERE s.token_hash = ? AND s.expira_em > ?');
            $hash = hash('sha256', $token);
            $q->execute([$hash, time()]);
            $u = $q->fetch();
            if ($u) {
                $agora = time();
                if ($agora - (int) $u['sessao_vista'] > 3600) {
                    $db->prepare('UPDATE sessoes SET visto_em = ?, expira_em = ? WHERE token_hash = ?')
                        ->execute([$agora, $agora + CF_SESSAO_DIAS * 86400, $hash]);
                    $db->prepare('UPDATE usuarios SET visto_em = ? WHERE id = ?')->execute([$agora, $u['id']]);
                }
                $u['id'] = (int) $u['id'];
                $u['admin'] = $u['papel'] === 'admin';
                $cache = $u;
            }
        }
    }
    if ($cache !== null && $cache['papel'] === 'bloqueado') {
        cf_erro(403, 'bloqueado', 'Esta conta foi bloqueada pela moderação.');
    }
    if ($cache === null && $obrigatorio) {
        cf_erro(401, 'sem_sessao', 'Entre na sua conta para continuar.');
    }
    return $cache;
}

function cf_admin(): array
{
    $u = cf_usuario();
    if (!$u['admin']) {
        cf_erro(403, 'so_admin', 'Só a administração pode fazer isso.');
    }
    return $u;
}

function cf_usuario_publico(array $u): array
{
    return [
        'id' => (int) $u['id'],
        'nome' => $u['nome'],
        'foto' => $u['foto'],
        'papel' => $u['papel'],
        'admin' => $u['papel'] === 'admin',
        // Por onde esta conta entra, e se a pessoa escolheu ocultar o e-mail na Apple
        'google' => strpos($u['google_sub'], 'apple:') !== 0,
        'apple' => !empty($u['apple_sub']),
        'email_oculto' => !empty($u['email_oculto']),
    ];
}

// ---------------------------------------------------------------- Google

function cf_http_json(string $url, array $cabecalhos = []): ?array
{
    if (!function_exists('curl_init')) {
        $ctx = stream_context_create(['http' => ['timeout' => 8, 'header' => implode("\r\n", $cabecalhos), 'ignore_errors' => true]]);
        $corpo = @file_get_contents($url, false, $ctx);
    } else {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 8,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_HTTPHEADER => $cabecalhos,
            CURLOPT_FOLLOWLOCATION => false,
        ]);
        $corpo = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        if ($status !== 200) {
            $corpo = false;
        }
    }
    if (!is_string($corpo) || $corpo === '') {
        return null;
    }
    $dados = json_decode($corpo, true);
    return is_array($dados) ? $dados : null;
}

// Confere com o Google que o token é deste app e de quem é. Devolve [sub, email, nome, foto] ou null.
function cf_google_identidade(string $accessToken): ?array
{
    if (!preg_match('/^[A-Za-z0-9._\-]{20,2048}$/', $accessToken)) {
        return null;
    }
    $info = cf_http_json('https://oauth2.googleapis.com/tokeninfo?access_token=' . rawurlencode($accessToken));
    if ($info === null || !preg_match(CF_CLIENT_IDS, (string) ($info['aud'] ?? ''))) {
        return null;
    }
    if ((int) ($info['expires_in'] ?? 0) <= 0) {
        return null;
    }
    $verificado = $info['email_verified'] ?? false;
    if (!($verificado === true || $verificado === 'true') || empty($info['email'])) {
        return null;
    }
    $perfil = cf_http_json('https://www.googleapis.com/oauth2/v3/userinfo', ['Authorization: Bearer ' . $accessToken]) ?: [];
    $sub = (string) ($info['sub'] ?? ($perfil['sub'] ?? ''));
    if ($sub === '') {
        return null;
    }
    $foto = cf_url($perfil['picture'] ?? '', 400) ?: '';
    return [
        'sub' => $sub,
        'email' => strtolower((string) $info['email']),
        'nome' => cf_linha($perfil['name'] ?? '', 80),
        'foto' => $foto,
    ];
}

// ---------------------------------------------------------------- perfil e posts

function cf_perfil_saida(?array $linha): ?array
{
    if (!$linha) {
        return null;
    }
    $funcoes = cf_json($linha['funcoes'], []);
    return [
        'tipos' => cf_json($linha['tipos'], []),
        'nome' => $linha['nome'],
        'cidade' => $linha['cidade'],
        'uf' => $linha['uf'],
        'areas' => cf_json($linha['areas'], []),
        'funcoes' => $funcoes ? $funcoes : new stdClass(),
        'conteudos' => cf_json($linha['conteudos'], []),
        'sobre' => $linha['sobre'],
        'whatsapp' => $linha['whatsapp'],
        'linkedin' => $linha['linkedin'] ?? '',
        'instagram' => $linha['instagram'] ?? '',
        'drt' => $linha['drt'] ?? '',
        'drt_uf' => $linha['drt_uf'] ?? '',
        'drt_categoria' => $linha['drt_categoria'] ?? '',
        'mostrar_email' => (bool) $linha['mostrar_email'],
        'visivel' => (bool) $linha['visivel'],
        'updated_at' => gmdate('Y-m-d\TH:i:s\Z', (int) $linha['atualizado_em']),
    ];
}

function cf_perfil_de(int $usuarioId): ?array
{
    $q = cf_db()->prepare('SELECT * FROM perfis WHERE usuario_id = ?');
    $q->execute([$usuarioId]);
    $linha = $q->fetch();
    return $linha ?: null;
}

// Post no mesmo formato que o app usa para os posts do arquivo mural.json
function cf_post_saida(array $p, bool $dono = false): array
{
    $areas = $p['areas'] === 'todas' ? 'todas' : cf_json($p['areas'], []);
    $saida = [
        'id' => $p['id'],
        'tipo' => $p['tipo'],
        'titulo' => $p['titulo'],
        'texto' => $p['texto'],
        'autor' => [
            'nome' => $p['autor_nome'],
            'verificado' => in_array($p['autor_papel'] ?? '', ['admin', 'verificado'], true),
            'id' => (int) $p['usuario_id'],
        ],
        'areas' => $areas,
        'regiao' => $p['regiao'],
        'data' => $p['data'],
        'data_fim' => $p['data_fim'],
        'hora' => $p['hora'],
        'local' => $p['local'],
        'valor' => $p['valor'],
        'link' => $p['link'],
        'link_rotulo' => $p['link_rotulo'],
        'instagram' => $p['instagram'],
        'contato' => ($p['contato_whatsapp'] || $p['contato_email'])
            ? ['whatsapp' => $p['contato_whatsapp'] ?: null, 'email' => $p['contato_email'] ?: null]
            : null,
        'publicado_em' => $p['publicado_em'] ?: date('Y-m-d', (int) $p['criado_em']),
        'expira_em' => $p['expira_em'],
        'editado_em' => !empty($p['editado_em']) ? date('Y-m-d', (int) $p['editado_em']) : null,
        'origem' => 'servidor',
        'preenchida' => !empty($p['preenchida']),
        'vaga' => !empty($p['vaga_id']),
        'exige_drt' => !empty($p['exige_drt']),
    ];
    if ($dono) {
        $saida['status'] = $p['status'];
        $saida['motivo'] = $p['motivo'];
        $saida['criado_em'] = (int) $p['criado_em'];
    }
    return $saida;
}
