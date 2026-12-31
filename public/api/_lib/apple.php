<?php
// Entrar com a Apple (só o app de iPhone usa).
//
// 1. O app manda o comprovante assinado pela Apple (identity token). Aqui a assinatura é conferida com as
//    chaves públicas da Apple, e também se ele foi feito para este app, há pouco tempo e para este pedido.
// 2. O código que vem junto é trocado por uma chave de renovação, que só serve para desfazer a ligação
//    com a Apple quando a pessoa exclui a conta (exigência da App Store, regra 5.1.1).
//
// O passo 2 precisa da chave "Entrar com a Apple" da conta de desenvolvedor. Ela fica FORA do site e do
// repositório, na pasta dos dados: o arquivo AuthKey_XXXXXXXXXX.p8 como a Apple entrega e um
// apple-equipe.txt com o Team ID. Sem os dois, o app não mostra o botão da Apple.

if (!defined('CF_API')) {
    http_response_code(404);
    exit;
}

const CF_APPLE_APP = 'br.com.pulodogatoead.controlefreelas';
const CF_APPLE_EMISSOR = 'https://appleid.apple.com';
const CF_APPLE_VALIDADE = 900; // o comprovante tem de ser de agora há pouco (15 minutos)

// Versão 10: conta que entra pela Apple. Quem só tem a Apple guarda google_sub = 'apple:<id>'.
function cf_migrar_v10(PDO $db): void
{
    $db->beginTransaction();
    $db->exec('ALTER TABLE usuarios ADD COLUMN apple_sub TEXT');
    $db->exec('ALTER TABLE usuarios ADD COLUMN apple_renovacao TEXT NOT NULL DEFAULT \'\'');
    $db->exec('ALTER TABLE usuarios ADD COLUMN email_oculto INTEGER NOT NULL DEFAULT 0');
    $db->exec('CREATE UNIQUE INDEX IF NOT EXISTS usuarios_apple ON usuarios(apple_sub)');
    $db->exec('PRAGMA user_version = 10');
    $db->commit();
}

// Endereço da Apple; nos testes da própria máquina, uma Apple de mentira
function cf_apple_url(string $caminho): string
{
    $teste = cf_dev() ? getenv('CF_APPLE_TESTE') : false;
    return (is_string($teste) && $teste !== '' ? $teste : CF_APPLE_EMISSOR) . $caminho;
}

// Chave da conta de desenvolvedor: ['equipe' => , 'id' => , 'chave' => ] ou null se ainda não foi posta
function cf_apple_config(): ?array
{
    static $config = false;
    if ($config !== false) {
        return $config;
    }
    $pasta = cf_pasta_dados();
    if ($pasta === null || !function_exists('openssl_sign')) {
        return $config = null;
    }
    $equipe = trim((string) @file_get_contents($pasta[0] . '/apple-equipe.txt', false, null, 0, 100));
    foreach (glob($pasta[0] . '/AuthKey_*.p8') ?: [] as $arquivo) {
        $chave = (string) @file_get_contents($arquivo, false, null, 0, 4096);
        if (preg_match('/AuthKey_([A-Z0-9]{10})\.p8$/', $arquivo, $m) && preg_match('/^[A-Z0-9]{10}$/', $equipe)
            && @openssl_pkey_get_private($chave) !== false) {
            return $config = ['equipe' => $equipe, 'id' => $m[1], 'chave' => $chave];
        }
    }
    return $config = null;
}

function cf_b64url(string $bytes): string
{
    return rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=');
}

function cf_b64url_ler(string $texto): string
{
    return (string) base64_decode(strtr($texto, '-_', '+/') . str_repeat('=', (4 - strlen($texto) % 4) % 4), true);
}

function cf_der(int $tipo, string $valor): string
{
    $n = strlen($valor);
    $tamanho = $n < 128 ? chr($n) : ($n < 256 ? "\x81" . chr($n) : "\x82" . pack('n', $n));
    return chr($tipo) . $tamanho . $valor;
}

// Chave pública no formato da Apple (n, e) para o formato que o PHP confere
function cf_apple_pem(array $jwk): ?string
{
    $n = cf_b64url_ler((string) ($jwk['n'] ?? ''));
    $e = cf_b64url_ler((string) ($jwk['e'] ?? ''));
    if (($jwk['kty'] ?? '') !== 'RSA' || strlen($n) < 256 || $e === '') {
        return null;
    }
    $inteiro = fn(string $v): string => cf_der(0x02, (ord($v[0]) & 0x80) ? "\0" . $v : $v);
    $rsa = cf_der(0x30, $inteiro($n) . $inteiro($e));
    $tipo = cf_der(0x30, "\x06\x09\x2A\x86\x48\x86\xF7\x0D\x01\x01\x01\x05\x00");
    return "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode(cf_der(0x30, $tipo . cf_der(0x03, "\0" . $rsa))), 64, "\n") . "-----END PUBLIC KEY-----\n";
}

// Chaves públicas da Apple, guardadas por um dia. Chave desconhecida: busca de novo, no máximo uma vez por minuto.
function cf_apple_chave_publica(string $kid): ?string
{
    $pasta = cf_pasta_dados();
    $arquivo = $pasta ? $pasta[0] . '/apple-chaves.json' : null;
    $guardado = $arquivo && is_file($arquivo) ? cf_json(@file_get_contents($arquivo), []) : [];
    $idade = time() - (int) ($guardado['lidas_em'] ?? 0);
    $achar = function (array $lista) use ($kid): ?array {
        foreach ($lista as $k) {
            if (is_array($k) && ($k['kid'] ?? '') === $kid) {
                return $k;
            }
        }
        return null;
    };
    $jwk = $achar($guardado['keys'] ?? []);
    if ($idade > 86400 || ($jwk === null && $idade > 60)) {
        $novas = cf_http_json(cf_apple_url('/auth/keys'));
        if (is_array($novas['keys'] ?? null)) {
            if ($arquivo) {
                @file_put_contents($arquivo, json_encode(['lidas_em' => time(), 'keys' => $novas['keys']]), LOCK_EX);
            }
            $jwk = $achar($novas['keys']);
        }
    }
    return $jwk ? cf_apple_pem($jwk) : null;
}

// Confere o comprovante. Devolve [sub, email, oculto, nome, foto] ou null.
function cf_apple_identidade(array $corpo): ?array
{
    $token = is_string($corpo['apple_token'] ?? null) ? $corpo['apple_token'] : '';
    $nonce = is_string($corpo['nonce'] ?? null) ? $corpo['nonce'] : '';
    if (strlen($token) > 4096 || !preg_match('/^([\w-]+)\.([\w-]+)\.([\w-]+)$/', $token, $partes) || !preg_match('/^[a-f0-9]{64}$/', $nonce)) {
        return null;
    }
    $cabecalho = cf_json(cf_b64url_ler($partes[1]), []);
    $dados = cf_json(cf_b64url_ler($partes[2]), []);
    if (($cabecalho['alg'] ?? '') !== 'RS256' || !is_string($cabecalho['kid'] ?? null) || !function_exists('openssl_verify')) {
        return null;
    }
    $chave = cf_apple_chave_publica($cabecalho['kid']);
    if ($chave === null || openssl_verify($partes[1] . '.' . $partes[2], cf_b64url_ler($partes[3]), $chave, OPENSSL_ALGO_SHA256) !== 1) {
        return null;
    }
    $agora = time();
    $feito = (int) ($dados['iat'] ?? 0);
    $sub = $dados['sub'] ?? '';
    if (($dados['iss'] ?? '') !== CF_APPLE_EMISSOR || ($dados['aud'] ?? '') !== CF_APPLE_APP
        || (int) ($dados['exp'] ?? 0) <= $agora || $feito < $agora - CF_APPLE_VALIDADE || $feito > $agora + 300
        || !is_string($dados['nonce'] ?? null) || !hash_equals(hash('sha256', $nonce), $dados['nonce'])
        || !is_string($sub) || !preg_match('/^[\w.-]{8,100}$/', $sub)) {
        return null;
    }
    $sim = fn($v): bool => $v === true || $v === 'true';
    $email = $sim($dados['email_verified'] ?? false) ? strtolower(cf_email($dados['email'] ?? '')) : '';
    return [
        'sub' => $sub,
        'email' => $email,
        'oculto' => $sim($dados['is_private_email'] ?? false) || substr($email, -strlen('@privaterelay.appleid.com')) === '@privaterelay.appleid.com',
        // O nome não vem no comprovante: a Apple entrega ao app, só na primeira vez
        'nome' => cf_linha($corpo['nome'] ?? '', 80),
        'foto' => '',
    ];
}

// Senha temporária que prova à Apple que o pedido é do dono do app
function cf_apple_senha(array $config): ?string
{
    $agora = time();
    $texto = cf_b64url(json_encode(['alg' => 'ES256', 'kid' => $config['id'], 'typ' => 'JWT'])) . '.'
        . cf_b64url(json_encode(['iss' => $config['equipe'], 'iat' => $agora, 'exp' => $agora + 300, 'aud' => CF_APPLE_EMISSOR, 'sub' => CF_APPLE_APP], JSON_UNESCAPED_SLASHES));
    $der = '';
    if (!openssl_sign($texto, $der, $config['chave'], OPENSSL_ALGO_SHA256)) {
        return null;
    }
    // O PHP devolve a assinatura num envelope (DER); a Apple quer só os dois números, com 32 bytes cada
    if (!preg_match('/^\x30.\x02(.)/s', $der, $m)) {
        return null;
    }
    $tamR = ord($m[1]);
    $r = substr($der, 4, $tamR);
    $s = substr($der, 6 + $tamR, ord($der[5 + $tamR]));
    $numero = fn(string $v): string => str_pad(ltrim($v, "\0"), 32, "\0", STR_PAD_LEFT);
    return $texto . '.' . cf_b64url($numero($r) . $numero($s));
}

// Pedido à Apple com a senha do app. Devolve [código da resposta, dados].
function cf_apple_pedir(string $caminho, array $campos): array
{
    $config = cf_apple_config();
    $senha = $config ? cf_apple_senha($config) : null;
    if ($senha === null || !function_exists('curl_init')) {
        return [0, []];
    }
    $ch = curl_init(cf_apple_url($caminho));
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 8,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_POSTFIELDS => http_build_query($campos + ['client_id' => CF_APPLE_APP, 'client_secret' => $senha]),
    ]);
    $corpo = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    if ($status !== 200) {
        error_log('controle-freelas: apple ' . $caminho . ': resposta ' . $status);
    }
    return [$status, cf_json(is_string($corpo) ? $corpo : '', [])];
}

// Troca o código do login pela chave de renovação. Falhou: '' (a pessoa entra do mesmo jeito).
function cf_apple_renovacao(string $codigo, string $sub): string
{
    if (!preg_match('/^[\w.-]{10,1000}$/', $codigo)) {
        return '';
    }
    [$status, $r] = cf_apple_pedir('/auth/token', ['grant_type' => 'authorization_code', 'code' => $codigo]);
    if ($status !== 200 || !is_string($r['refresh_token'] ?? null)) {
        return '';
    }
    // Só guarda se o código for desta mesma pessoa
    $partes = explode('.', (string) ($r['id_token'] ?? ''));
    $dono = cf_json(cf_b64url_ler($partes[1] ?? ''), [])['sub'] ?? '';
    return $dono === $sub ? substr($r['refresh_token'], 0, 1000) : '';
}

// Desfaz a ligação com a Apple. null = a conta não usa a Apple; false = não deu (a pessoa desfaz em Ajustes).
function cf_apple_revogar(array $u): ?bool
{
    if (empty($u['apple_sub'])) {
        return null;
    }
    if (empty($u['apple_renovacao'])) {
        return false;
    }
    return cf_apple_pedir('/auth/revoke', ['token' => $u['apple_renovacao'], 'token_type_hint' => 'refresh_token'])[0] === 200;
}

// ---------------------------------------------------------------- a quem pertence o login

// Conta deste login, ou null. Com o mesmo e-mail confirmado pelos dois (Apple e Google), é a mesma conta:
// quem entrou pela Apple no iPhone e pelo Google no Android não fica com duas.
function cf_conta_do_login(array $identidade, bool $apple): ?array
{
    $db = cf_db();
    $q = $db->prepare('SELECT * FROM usuarios WHERE ' . ($apple ? 'apple_sub' : 'google_sub') . ' = ?');
    $q->execute([$identidade['sub']]);
    $u = $q->fetch();
    if ($u || $identidade['email'] === '' || !empty($identidade['oculto'])) {
        return $u ?: null;
    }
    $q = $db->prepare('SELECT * FROM usuarios WHERE email = ? AND ' . ($apple ? 'apple_sub IS NULL' : 'google_sub LIKE \'apple:%\'') . ' ORDER BY visto_em DESC LIMIT 1');
    $q->execute([$identidade['email']]);
    $u = $q->fetch();
    if (!$u) {
        return null;
    }
    if ($apple && $u['papel'] === 'admin') {
        cf_erro(403, 'so_google', 'Esta conta é da administração: entre com o Google.');
    }
    if ($u['papel'] !== 'bloqueado') {
        $coluna = $apple ? 'apple_sub' : 'google_sub';
        $db->prepare("UPDATE usuarios SET $coluna = ? WHERE id = ?")->execute([$identidade['sub'], $u['id']]);
        $u[$coluna] = $identidade['sub'];
    }
    return $u;
}
