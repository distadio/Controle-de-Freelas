<?php
// Controle & Freela: bloquear e denunciar pessoas.
// Carregado por index.php; usa as funções de base.php.
//
// O bloqueio vale nos dois sentidos: quem bloqueou e quem foi bloqueado deixam de se ver no Mural,
// nos comentários, na Rede e no perfil, e não trocam mais pedidos, interesses nem convites.
// Ninguém é avisado: para quem foi bloqueado, a outra pessoa só "não está mais lá".
// Nada é apagado (contatos e interesses ficam escondidos), então desbloquear devolve tudo.
// Trabalhos já aceitos continuam em Trabalhos: há cobrança e pagamento em aberto entre os dois.

if (!defined('CF_API')) {
    http_response_code(403);
    exit;
}

// Com três denúncias abertas de pessoas diferentes, a pessoa sai da busca da Rede até a administração olhar
const CF_DENUNCIAS_PESSOA = 3;

// Versão 9: bloqueio entre pessoas e denúncia de pessoas.
function cf_migrar_v9(PDO $db): void
{
    $db->beginTransaction();
    $db->exec('CREATE TABLE IF NOT EXISTS bloqueios (
        de_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        para_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        criado_em INTEGER NOT NULL,
        PRIMARY KEY (de_id, para_id)
    )');
    $db->exec('CREATE INDEX IF NOT EXISTS bloqueios_para ON bloqueios (para_id)');
    $db->exec('CREATE TABLE IF NOT EXISTS pessoa_denuncias (
        para_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        de_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        motivo TEXT NOT NULL DEFAULT \'\',
        resolvida INTEGER NOT NULL DEFAULT 0,
        criado_em INTEGER NOT NULL,
        PRIMARY KEY (para_id, de_id)
    )');
    $db->exec('PRAGMA user_version = 9');
    $db->commit();
}

// Trecho de consulta que tira quem tem bloqueio (em qualquer sentido) com $eu.
// $coluna é sempre um nome de coluna escrito no código; $eu é o número da conta ou outro nome de coluna.
function cf_sem_bloqueio(string $coluna, $eu): string
{
    $eu = is_int($eu) ? (string) $eu : $eu;
    return ' AND NOT EXISTS (SELECT 1 FROM bloqueios bq WHERE (bq.de_id = ' . $eu . ' AND bq.para_id = ' . $coluna . ')
        OR (bq.de_id = ' . $coluna . ' AND bq.para_id = ' . $eu . '))';
}

// Eu bloqueei esta pessoa?
function cf_bloqueei(int $eu, int $outro): bool
{
    $q = cf_db()->prepare('SELECT 1 FROM bloqueios WHERE de_id = ? AND para_id = ?');
    $q->execute([$eu, $outro]);
    return (bool) $q->fetchColumn();
}

// Há bloqueio entre as duas pessoas, em qualquer sentido?
function cf_ha_bloqueio(int $a, int $b): bool
{
    return $a !== $b && (cf_bloqueei($a, $b) || cf_bloqueei($b, $a));
}

// O post some para quem tem bloqueio com o autor. Comunicados da administração aparecem para todos.
function cf_post_escondido(array $post, ?array $u): bool
{
    return $u !== null && $post['tipo'] !== 'comunicado' && cf_ha_bloqueio($u['id'], (int) $post['usuario_id']);
}

// A pessoa citada no pedido (tem de existir e não pode ser eu mesmo)
function cf_pessoa_do_pedido(array $corpo, array $u): int
{
    $id = (int) ($corpo['id'] ?? 0);
    if ($id === $u['id']) {
        cf_erro(400, 'proprio', 'Essa conta é a sua.');
    }
    $q = cf_db()->prepare('SELECT 1 FROM usuarios WHERE id = ?');
    $q->execute([$id]);
    if (!$q->fetchColumn()) {
        cf_erro(404, 'pessoa', 'Pessoa não encontrada.');
    }
    return $id;
}

function rota_pessoa_bloquear(): void
{
    $u = cf_usuario();
    $id = cf_pessoa_do_pedido(cf_corpo(), $u);
    cf_limite('bloquear:' . $u['id'], 60, 86400);
    $db = cf_db();
    $agora = time();
    $db->beginTransaction();
    $db->prepare('INSERT OR IGNORE INTO bloqueios (de_id, para_id, criado_em) VALUES (?, ?, ?)')->execute([$u['id'], $id, $agora]);
    // Convites ainda sem resposta terminam como qualquer outro: o meu é cancelado, o da outra pessoa é recusado
    $db->prepare('UPDATE jobs SET status = \'cancelado\', motivo = \'Cancelado pelo contratante\', respondido_em = ? WHERE status = \'convite\' AND de_id = ? AND para_id = ?')
        ->execute([$agora, $u['id'], $id]);
    $db->prepare('UPDATE jobs SET status = \'recusado\', motivo = NULL, respondido_em = ? WHERE status = \'convite\' AND de_id = ? AND para_id = ?')
        ->execute([$agora, $id, $u['id']]);
    $db->commit();
    $q = $db->prepare('SELECT COUNT(*) FROM jobs WHERE status IN (\'aceito\', \'cobrado\', \'pago_informado\')
        AND ((de_id = ? AND para_id = ?) OR (de_id = ? AND para_id = ?))');
    $q->execute([$u['id'], $id, $id, $u['id']]);
    cf_ok(['trabalhos_abertos' => (int) $q->fetchColumn()]);
}

function rota_pessoa_desbloquear(): void
{
    $u = cf_usuario();
    cf_db()->prepare('DELETE FROM bloqueios WHERE de_id = ? AND para_id = ?')->execute([$u['id'], (int) (cf_corpo()['id'] ?? 0)]);
    cf_ok();
}

function rota_bloqueados(): void
{
    $u = cf_usuario();
    $q = cf_db()->prepare('SELECT b.para_id, b.criado_em, us.foto, COALESCE(NULLIF(pf.nome, \'\'), us.nome) AS nome
        FROM bloqueios b JOIN usuarios us ON us.id = b.para_id LEFT JOIN perfis pf ON pf.usuario_id = us.id
        WHERE b.de_id = ? ORDER BY b.criado_em DESC LIMIT 500');
    $q->execute([$u['id']]);
    $lista = [];
    foreach ($q->fetchAll() as $b) {
        $lista[] = ['id' => (int) $b['para_id'], 'nome' => $b['nome'], 'foto' => $b['foto'], 'quando' => (int) $b['criado_em']];
    }
    cf_ok(['bloqueados' => $lista]);
}

function rota_pessoa_denunciar(): void
{
    $u = cf_usuario();
    $corpo = cf_corpo();
    $id = cf_pessoa_do_pedido($corpo, $u);
    $motivo = cf_txt($corpo['motivo'] ?? '', 300);
    if (mb_strlen($motivo) < 3) {
        cf_erro(400, 'motivo', 'Conte o que aconteceu.');
    }
    cf_limite('denuncia:' . $u['id'], 20, 86400);
    // Denunciar de novo depois de a administração ter olhado abre a denúncia outra vez
    cf_db()->prepare('INSERT INTO pessoa_denuncias (para_id, de_id, motivo, criado_em) VALUES (?, ?, ?, ?)
        ON CONFLICT (para_id, de_id) DO UPDATE SET motivo = excluded.motivo, criado_em = excluded.criado_em, resolvida = 0')
        ->execute([$id, $u['id'], $motivo, time()]);
    cf_ok();
}

// ================================================================ administração

// Quantas pessoas têm denúncia aberta (as contas já bloqueadas pela administração não contam)
function cf_pessoas_denunciadas(): int
{
    return (int) cf_db()->query('SELECT COUNT(DISTINCT d.para_id) FROM pessoa_denuncias d JOIN usuarios us ON us.id = d.para_id
        WHERE d.resolvida = 0 AND us.papel != \'bloqueado\'')->fetchColumn();
}

function rota_admin_pessoas_denunciadas(): void
{
    cf_admin();
    $q = cf_db()->query('SELECT d.para_id, d.motivo, d.criado_em, us.email, us.papel, COALESCE(NULLIF(pf.nome, \'\'), us.nome) AS nome,
            COALESCE(NULLIF(pq.nome, \'\'), uq.nome) AS quem
        FROM pessoa_denuncias d
        JOIN usuarios us ON us.id = d.para_id LEFT JOIN perfis pf ON pf.usuario_id = us.id
        JOIN usuarios uq ON uq.id = d.de_id LEFT JOIN perfis pq ON pq.usuario_id = uq.id
        WHERE d.resolvida = 0 AND us.papel != \'bloqueado\' ORDER BY d.criado_em DESC LIMIT 300');
    $porPessoa = [];
    foreach ($q->fetchAll() as $d) {
        $id = (int) $d['para_id'];
        if (!isset($porPessoa[$id])) {
            $porPessoa[$id] = ['id' => $id, 'nome' => $d['nome'], 'email' => $d['email'], 'admin' => $d['papel'] === 'admin', 'denuncias' => []];
        }
        $porPessoa[$id]['denuncias'][] = ['quem' => $d['quem'], 'motivo' => $d['motivo'], 'quando' => (int) $d['criado_em']];
    }
    foreach ($porPessoa as &$p) {
        $p['fora_da_busca'] = !$p['admin'] && count($p['denuncias']) >= CF_DENUNCIAS_PESSOA;
    }
    unset($p);
    cf_ok(['pessoas' => array_values($porPessoa)]);
}

// Arquiva as denúncias de uma pessoa: ela continua no app (e volta à busca da Rede, se tinha saído)
function rota_admin_pessoa_resolver(): void
{
    cf_admin();
    cf_resolver_denuncias_da_pessoa((int) (cf_corpo()['id'] ?? 0));
    cf_ok();
}

function cf_resolver_denuncias_da_pessoa(int $id): void
{
    cf_db()->prepare('UPDATE pessoa_denuncias SET resolvida = 1 WHERE para_id = ?')->execute([$id]);
}
