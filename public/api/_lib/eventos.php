<?php
// Controle & Freela: painel do contratante. Eventos, escala da equipe por disciplina,
// vagas publicadas no Mural, ocorrências (privadas de quem contrata) e o perfil público.
// Carregado por index.php; usa as funções de base.php e extras.php.

if (!defined('CF_API')) {
    http_response_code(403);
    exit;
}

const CF_OCORRENCIAS = ['atraso', 'falta', 'hora_extra', 'elogio', 'outro'];

// Versão 6 do banco: eventos, escala e ocorrências; vaga ligada a post; valor proposto no interesse.
function cf_migrar_v6(PDO $db): void
{
    $db->beginTransaction();
    $db->exec('CREATE TABLE IF NOT EXISTS eventos (
        id TEXT PRIMARY KEY,
        usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        nome TEXT NOT NULL,
        cliente TEXT NOT NULL DEFAULT \'\',
        local TEXT NOT NULL DEFAULT \'\',
        data TEXT NOT NULL,
        data_fim TEXT,
        orcamento REAL NOT NULL DEFAULT 0,
        notas TEXT NOT NULL DEFAULT \'\',
        arquivado INTEGER NOT NULL DEFAULT 0,
        criado_em INTEGER NOT NULL,
        atualizado_em INTEGER NOT NULL
    )');
    $db->exec('CREATE INDEX IF NOT EXISTS eventos_dono ON eventos (usuario_id, data)');
    $db->exec('CREATE TABLE IF NOT EXISTS escala (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        evento_id TEXT NOT NULL REFERENCES eventos(id) ON DELETE CASCADE,
        area TEXT NOT NULL,
        funcao TEXT NOT NULL,
        cache REAL NOT NULL DEFAULT 0,
        chamada TEXT,
        hora_fim TEXT,
        obs TEXT NOT NULL DEFAULT \'\',
        status TEXT NOT NULL DEFAULT \'aberta\',
        membro_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
        nome_externo TEXT NOT NULL DEFAULT \'\',
        contato_externo TEXT NOT NULL DEFAULT \'\',
        job_id TEXT,
        post_id TEXT,
        pago INTEGER NOT NULL DEFAULT 0,
        criado_em INTEGER NOT NULL
    )');
    $db->exec('CREATE INDEX IF NOT EXISTS escala_evento ON escala (evento_id)');
    $db->exec('CREATE TABLE IF NOT EXISTS ocorrencias (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        evento_id TEXT NOT NULL REFERENCES eventos(id) ON DELETE CASCADE,
        dono_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        pessoa_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
        pessoa_nome TEXT NOT NULL DEFAULT \'\',
        tipo TEXT NOT NULL,
        texto TEXT NOT NULL DEFAULT \'\',
        criado_em INTEGER NOT NULL
    )');
    $db->exec('CREATE INDEX IF NOT EXISTS ocorrencias_dono ON ocorrencias (dono_id, pessoa_id)');
    $db->exec('ALTER TABLE posts ADD COLUMN vaga_id INTEGER');
    $db->exec('ALTER TABLE posts ADD COLUMN preenchida INTEGER NOT NULL DEFAULT 0');
    $db->exec('ALTER TABLE interesses ADD COLUMN valor_proposto TEXT NOT NULL DEFAULT \'\'');
    $db->exec('PRAGMA user_version = 6');
    $db->commit();
}

// ---------------------------------------------------------------- apoio

function cf_evento_do_pedido($id, array $u): array
{
    if (!is_string($id) || !preg_match('/^e[a-f0-9]{16}$/', $id)) {
        cf_erro(404, 'evento', 'Evento não encontrado.');
    }
    $q = cf_db()->prepare('SELECT * FROM eventos WHERE id = ? AND usuario_id = ?');
    $q->execute([$id, $u['id']]);
    $e = $q->fetch();
    if (!$e) {
        cf_erro(404, 'evento', 'Evento não encontrado.');
    }
    return $e;
}

// Vaga da escala + o evento dela, só para o dono do evento
function cf_vaga_do_pedido($id, array $u): array
{
    $q = cf_db()->prepare('SELECT s.*, e.usuario_id AS dono_id, e.nome AS evento_nome, e.data AS evento_data, e.data_fim AS evento_data_fim,
            e.local AS evento_local FROM escala s JOIN eventos e ON e.id = s.evento_id WHERE s.id = ? AND e.usuario_id = ?');
    $q->execute([(int) $id, $u['id']]);
    $v = $q->fetch();
    if (!$v) {
        cf_erro(404, 'vaga', 'Vaga não encontrada.');
    }
    return $v;
}

// Situação que vale para a vaga: a do convite (quando a pessoa tem conta) ou a anotada à mão
function cf_vaga_situacao(array $v): array
{
    $job = $v['job_status'] ?? null;
    if (!empty($v['job_id']) && $job !== null) {
        $mapa = ['convite' => 'convidado', 'aceito' => 'confirmado', 'cobrado' => 'confirmado', 'pago_informado' => 'confirmado',
            'pago' => 'confirmado', 'recusado' => 'recusado', 'cancelado' => 'cancelado'];
        return ['status' => $mapa[$job] ?? 'convidado', 'pago' => $job === 'pago', 'cobrado' => $job === 'cobrado', 'pagamento' => $job];
    }
    return ['status' => $v['status'], 'pago' => (bool) $v['pago'], 'cobrado' => false, 'pagamento' => null];
}

function cf_vaga_saida(array $v): array
{
    $s = cf_vaga_situacao($v);
    $temPessoa = !empty($v['membro_id']) || $v['nome_externo'] !== '';
    return [
        'id' => (int) $v['id'],
        'area' => $v['area'],
        'funcao' => $v['funcao'],
        'cache' => (float) $v['cache'],
        'chamada' => $v['chamada'],
        'hora_fim' => $v['hora_fim'],
        'obs' => $v['obs'],
        'status' => $temPessoa ? $s['status'] : 'aberta',
        'pago' => $s['pago'],
        'cobrado' => $s['cobrado'],
        'pessoa' => $temPessoa ? [
            'id' => !empty($v['membro_id']) ? (int) $v['membro_id'] : null,
            'nome' => !empty($v['membro_id']) ? ($v['membro_nome'] ?? '') : $v['nome_externo'],
            'foto' => $v['membro_foto'] ?? '',
            'contato' => !empty($v['membro_id']) ? null : ($v['contato_externo'] ?: null),
        ] : null,
        'job_id' => $v['job_id'] ?: null,
        'post_id' => $v['post_id'] ?: null,
        'post_status' => $v['post_status'] ?? null,
        'interessados' => (int) ($v['n_interessados'] ?? 0),
    ];
}

function cf_escala_do_evento(string $eventoId): array
{
    $q = cf_db()->prepare('SELECT s.*, j.status AS job_status, us.foto AS membro_foto,
            COALESCE(NULLIF(pf.nome, \'\'), us.nome) AS membro_nome, p.status AS post_status,
            (SELECT COUNT(*) FROM interesses i WHERE i.post_id = s.post_id' . cf_sem_bloqueio('i.usuario_id', 'p.usuario_id') . ') AS n_interessados
        FROM escala s
        LEFT JOIN jobs j ON j.id = s.job_id
        LEFT JOIN usuarios us ON us.id = s.membro_id
        LEFT JOIN perfis pf ON pf.usuario_id = s.membro_id
        LEFT JOIN posts p ON p.id = s.post_id
        WHERE s.evento_id = ? ORDER BY s.area, s.chamada, s.id');
    $q->execute([$eventoId]);
    return array_map('cf_vaga_saida', $q->fetchAll());
}

// Números do evento: equipe e dinheiro
function cf_evento_resumo(array $vagas, float $orcamento): array
{
    $r = ['vagas' => 0, 'confirmados' => 0, 'convidados' => 0, 'abertas' => 0, 'comprometido' => 0.0, 'pago' => 0.0, 'cobrancas' => 0];
    foreach ($vagas as $v) {
        if ($v['status'] === 'cancelado' || $v['status'] === 'recusado') {
            // Vaga cuja pessoa saiu conta como aberta (precisa de outra pessoa)
            $r['vagas']++;
            $r['abertas']++;
            continue;
        }
        $r['vagas']++;
        if ($v['status'] === 'confirmado') {
            $r['confirmados']++;
            $r['comprometido'] += $v['cache'];
            if ($v['pago']) {
                $r['pago'] += $v['cache'];
            }
            if ($v['cobrado']) {
                $r['cobrancas']++;
            }
        } elseif ($v['status'] === 'convidado') {
            $r['convidados']++;
        } else {
            $r['abertas']++;
        }
    }
    $r['orcamento'] = $orcamento;
    $r['a_pagar'] = round($r['comprometido'] - $r['pago'], 2);
    return $r;
}

function cf_evento_saida(array $e, array $vagas): array
{
    return [
        'id' => $e['id'],
        'nome' => $e['nome'],
        'cliente' => $e['cliente'],
        'local' => $e['local'],
        'data' => $e['data'],
        'data_fim' => $e['data_fim'],
        'orcamento' => (float) $e['orcamento'],
        'notas' => $e['notas'],
        'arquivado' => (bool) $e['arquivado'],
        'resumo' => cf_evento_resumo($vagas, (float) $e['orcamento']),
    ];
}

// Posso chamar esta pessoa? Só contato aceito da Rede ou quem demonstrou interesse num post meu.
function cf_pode_convidar(int $eu, int $outro): bool
{
    if ($eu === $outro || cf_ha_bloqueio($eu, $outro)) {
        return false;
    }
    $db = cf_db();
    $q = $db->prepare('SELECT 1 FROM usuarios WHERE id = ? AND papel != \'bloqueado\'');
    $q->execute([$outro]);
    if (!$q->fetchColumn()) {
        return false;
    }
    $q = $db->prepare('SELECT 1 FROM contatos WHERE status = \'aceito\' AND ((de_id = ? AND para_id = ?) OR (de_id = ? AND para_id = ?))');
    $q->execute([$eu, $outro, $outro, $eu]);
    if ($q->fetchColumn()) {
        return true;
    }
    $q = $db->prepare('SELECT 1 FROM interesses i JOIN posts p ON p.id = i.post_id WHERE i.usuario_id = ? AND p.usuario_id = ?');
    $q->execute([$outro, $eu]);
    return (bool) $q->fetchColumn();
}

// Cria o convite de trabalho (o mesmo da tela Trabalhos) e devolve o id
function cf_job_criar(int $de, int $para, array $j): string
{
    $id = 'j' . bin2hex(random_bytes(8));
    cf_db()->prepare('INSERT INTO jobs (id, de_id, para_id, titulo, descricao, data, data_fim, hora_inicio, hora_fim, local, valor, vencimento, status, criado_em)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, \'convite\', ?)')
        ->execute([$id, $de, $para, $j['titulo'], $j['descricao'] ?? '', $j['data'], $j['data_fim'] ?? null,
            $j['hora_inicio'] ?? null, $j['hora_fim'] ?? null, ($j['local'] ?? '') ?: null, $j['valor'], $j['vencimento'] ?? null, time()]);
    return $id;
}

// O convite de uma vaga foi respondido: se aceito, o post da vaga (se houver) fica como preenchida
function cf_escala_apos_job(string $jobId, string $status): void
{
    if ($status !== 'aceito') {
        return;
    }
    cf_db()->prepare('UPDATE posts SET preenchida = 1 WHERE id IN (SELECT post_id FROM escala WHERE job_id = ? AND post_id IS NOT NULL)')
        ->execute([$jobId]);
}

// ================================================================ eventos

function rota_eventos(): void
{
    $u = cf_usuario();
    $q = cf_db()->prepare('SELECT * FROM eventos WHERE usuario_id = ? ORDER BY data DESC, criado_em DESC LIMIT 300');
    $q->execute([$u['id']]);
    $lista = [];
    foreach ($q->fetchAll() as $e) {
        $lista[] = cf_evento_saida($e, cf_escala_do_evento($e['id']));
    }
    cf_ok(['eventos' => $lista]);
}

function rota_evento(): void
{
    $u = cf_usuario();
    $e = cf_evento_do_pedido($_GET['id'] ?? '', $u);
    $vagas = cf_escala_do_evento($e['id']);
    $q = cf_db()->prepare('SELECT id, pessoa_id, pessoa_nome, tipo, texto, criado_em FROM ocorrencias WHERE evento_id = ? ORDER BY criado_em DESC');
    $q->execute([$e['id']]);
    $ocorrencias = [];
    foreach ($q->fetchAll() as $o) {
        $ocorrencias[] = ['id' => (int) $o['id'], 'pessoa_id' => $o['pessoa_id'] !== null ? (int) $o['pessoa_id'] : null,
            'pessoa_nome' => $o['pessoa_nome'], 'tipo' => $o['tipo'], 'texto' => $o['texto'], 'quando' => (int) $o['criado_em']];
    }
    cf_ok(['evento' => cf_evento_saida($e, $vagas), 'escala' => $vagas, 'ocorrencias' => $ocorrencias]);
}

function rota_evento_salvar(): void
{
    $u = cf_usuario();
    $corpo = cf_corpo();
    $d = is_array($corpo['evento'] ?? null) ? $corpo['evento'] : [];
    $nome = cf_linha($d['nome'] ?? '', 90);
    if (mb_strlen($nome) < 3) {
        cf_erro(400, 'nome', 'Dê um nome ao evento.');
    }
    $data = cf_data($d['data'] ?? null);
    if ($data === null) {
        cf_erro(400, 'data', 'Informe a data do evento.');
    }
    $dataFim = cf_data($d['data_fim'] ?? null);
    if ($dataFim !== null && $dataFim <= $data) {
        $dataFim = null;
    }
    $orcamento = round((float) ($d['orcamento'] ?? 0), 2);
    if ($orcamento < 0 || $orcamento > 100000000) {
        cf_erro(400, 'orcamento', 'Orçamento inválido.');
    }
    $campos = [$nome, cf_linha($d['cliente'] ?? '', 80), cf_linha($d['local'] ?? '', 100), $data, $dataFim, $orcamento,
        cf_txt($d['notas'] ?? '', 1000), !empty($d['arquivado']) ? 1 : 0, time()];
    $db = cf_db();
    if (!empty($corpo['id'])) {
        $e = cf_evento_do_pedido($corpo['id'], $u);
        $campos[] = $e['id'];
        $db->prepare('UPDATE eventos SET nome = ?, cliente = ?, local = ?, data = ?, data_fim = ?, orcamento = ?, notas = ?, arquivado = ?, atualizado_em = ? WHERE id = ?')
            ->execute($campos);
        cf_ok(['id' => $e['id']]);
    }
    cf_limite('evento:' . $u['id'], 40, 86400);
    $id = 'e' . bin2hex(random_bytes(8));
    $db->prepare('INSERT INTO eventos (nome, cliente, local, data, data_fim, orcamento, notas, arquivado, atualizado_em, id, usuario_id, criado_em)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')->execute(array_merge($campos, [$id, $u['id'], time()]));
    cf_ok(['id' => $id]);
}

function rota_evento_remover(): void
{
    $u = cf_usuario();
    $e = cf_evento_do_pedido(cf_corpo()['id'] ?? '', $u);
    $db = cf_db();
    // Convites ainda sem pagamento são cancelados junto; os já pagos ficam no histórico de Trabalhos
    $db->prepare('UPDATE jobs SET status = \'cancelado\', motivo = \'Cancelado pelo contratante: evento removido\'
        WHERE id IN (SELECT job_id FROM escala WHERE evento_id = ? AND job_id IS NOT NULL) AND status IN (\'convite\', \'aceito\', \'cobrado\')')
        ->execute([$e['id']]);
    $db->prepare('DELETE FROM posts WHERE id IN (SELECT post_id FROM escala WHERE evento_id = ? AND post_id IS NOT NULL)')->execute([$e['id']]);
    $db->prepare('DELETE FROM eventos WHERE id = ?')->execute([$e['id']]);
    cf_ok();
}

// ================================================================ escala (vagas e pessoas)

function cf_vaga_campos(array $d): array
{
    $area = in_array($d['area'] ?? '', CF_AREAS, true) ? $d['area'] : '';
    if ($area === '') {
        cf_erro(400, 'area', 'Escolha a disciplina da vaga.');
    }
    $funcao = cf_linha($d['funcao'] ?? '', 60);
    if (mb_strlen($funcao) < 2) {
        cf_erro(400, 'funcao', 'Diga qual é a função.');
    }
    $cache = round((float) ($d['cache'] ?? 0), 2);
    if ($cache < 0 || $cache > 1000000) {
        cf_erro(400, 'cache', 'Cachê inválido.');
    }
    return ['area' => $area, 'funcao' => $funcao, 'cache' => $cache, 'chamada' => cf_hora($d['chamada'] ?? null),
        'hora_fim' => cf_hora($d['hora_fim'] ?? null), 'obs' => cf_txt($d['obs'] ?? '', 300)];
}

// Põe uma pessoa na vaga: com conta (vira convite de trabalho) ou de fora (só nome e contato)
function cf_vaga_atribuir(array $v, array $u, array $d): void
{
    $db = cf_db();
    $membro = (int) ($d['membro_id'] ?? 0);
    if ($membro > 0) {
        if (!cf_pode_convidar($u['id'], $membro)) {
            cf_erro(403, 'nao_e_contato', 'Só dá para convidar um contato da Rede ou quem demonstrou interesse num post seu.');
        }
        cf_limite('job:' . $u['id'], 60, 86400);
        $job = cf_job_criar($u['id'], $membro, [
            'titulo' => mb_substr($v['funcao'] . ' • ' . $v['evento_nome'], 0, 90),
            'descricao' => $v['obs'],
            'data' => $v['evento_data'],
            'data_fim' => $v['evento_data_fim'],
            'hora_inicio' => $v['chamada'],
            'hora_fim' => $v['hora_fim'],
            'local' => $v['evento_local'],
            'valor' => (float) $v['cache'],
            'vencimento' => null,
        ]);
        $db->prepare('UPDATE escala SET membro_id = ?, nome_externo = \'\', contato_externo = \'\', job_id = ?, status = \'convidado\', pago = 0 WHERE id = ?')
            ->execute([$membro, $job, $v['id']]);
        return;
    }
    $nome = cf_linha($d['nome_externo'] ?? '', 60);
    if (mb_strlen($nome) < 2) {
        cf_erro(400, 'pessoa', 'Escolha um contato ou escreva o nome da pessoa.');
    }
    $db->prepare('UPDATE escala SET membro_id = NULL, nome_externo = ?, contato_externo = ?, job_id = NULL, status = ?, pago = 0 WHERE id = ?')
        ->execute([$nome, cf_whats($d['contato_externo'] ?? ''), !empty($d['confirmado']) ? 'confirmado' : 'convidado', $v['id']]);
    if (!empty($d['confirmado']) && !empty($v['post_id'])) {
        $db->prepare('UPDATE posts SET preenchida = 1 WHERE id = ?')->execute([$v['post_id']]);
    }
}

// Tira a pessoa da vaga (cancela o convite que ainda não foi pago)
function cf_vaga_liberar(array $v, string $motivo = ''): void
{
    $db = cf_db();
    if (!empty($v['job_id'])) {
        $db->prepare('UPDATE jobs SET status = \'cancelado\', motivo = ?, respondido_em = ? WHERE id = ? AND status IN (\'convite\', \'aceito\', \'cobrado\')')
            ->execute(['Cancelado pelo contratante' . ($motivo !== '' ? ': ' . $motivo : ''), time(), $v['job_id']]);
    }
    $db->prepare('UPDATE escala SET membro_id = NULL, nome_externo = \'\', contato_externo = \'\', job_id = NULL, status = \'aberta\', pago = 0 WHERE id = ?')
        ->execute([$v['id']]);
    if (!empty($v['post_id'])) {
        $db->prepare('UPDATE posts SET preenchida = 0 WHERE id = ?')->execute([$v['post_id']]);
    }
}

function rota_escala_salvar(): void
{
    $u = cf_usuario();
    $corpo = cf_corpo();
    $d = is_array($corpo['vaga'] ?? null) ? $corpo['vaga'] : [];
    $db = cf_db();
    if (!empty($corpo['id'])) {
        $v = cf_vaga_do_pedido($corpo['id'], $u);
        $c = cf_vaga_campos($d);
        // Com convite enviado, o que foi combinado (função, cachê, horário) não muda por aqui: é preciso tirar a pessoa e convidar de novo
        if (!empty($v['job_id'])) {
            $db->prepare('UPDATE escala SET obs = ? WHERE id = ?')->execute([$c['obs'], $v['id']]);
            cf_ok(['id' => (int) $v['id'], 'travada' => true]);
        }
        $db->prepare('UPDATE escala SET area = ?, funcao = ?, cache = ?, chamada = ?, hora_fim = ?, obs = ? WHERE id = ?')
            ->execute([$c['area'], $c['funcao'], $c['cache'], $c['chamada'], $c['hora_fim'], $c['obs'], $v['id']]);
        cf_ok(['id' => (int) $v['id']]);
    }
    $e = cf_evento_do_pedido($corpo['evento_id'] ?? '', $u);
    $c = cf_vaga_campos($d);
    $quantas = max(1, min(20, (int) ($d['quantidade'] ?? 1)));
    $q = $db->prepare('SELECT COUNT(*) FROM escala WHERE evento_id = ?');
    $q->execute([$e['id']]);
    if ((int) $q->fetchColumn() + $quantas > 300) {
        cf_erro(400, 'muitas_vagas', 'Este evento já tem vagas demais.');
    }
    $ids = [];
    for ($i = 0; $i < $quantas; $i++) {
        $db->prepare('INSERT INTO escala (evento_id, area, funcao, cache, chamada, hora_fim, obs, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
            ->execute([$e['id'], $c['area'], $c['funcao'], $c['cache'], $c['chamada'], $c['hora_fim'], $c['obs'], time()]);
        $ids[] = (int) $db->lastInsertId();
    }
    // Vaga criada já com a pessoa
    if ($quantas === 1 && (!empty($d['membro_id']) || !empty($d['nome_externo']))) {
        cf_vaga_atribuir(cf_vaga_do_pedido($ids[0], $u), $u, $d);
    }
    cf_ok(['ids' => $ids]);
}

function rota_escala_atribuir(): void
{
    $u = cf_usuario();
    $corpo = cf_corpo();
    $v = cf_vaga_do_pedido($corpo['id'] ?? 0, $u);
    if (!empty($v['job_id'])) {
        $q = cf_db()->prepare('SELECT status FROM jobs WHERE id = ?');
        $q->execute([$v['job_id']]);
        if (in_array($q->fetchColumn(), ['convite', 'aceito', 'cobrado', 'pago_informado', 'pago'], true)) {
            cf_erro(400, 'ocupada', 'Esta vaga já tem uma pessoa. Tire a pessoa antes de escalar outra.');
        }
    }
    cf_vaga_atribuir($v, $u, $corpo);
    cf_ok();
}

function rota_escala_liberar(): void
{
    $u = cf_usuario();
    $corpo = cf_corpo();
    $v = cf_vaga_do_pedido($corpo['id'] ?? 0, $u);
    cf_vaga_liberar($v, cf_linha($corpo['motivo'] ?? '', 200));
    cf_ok();
}

// Pessoa de fora do app: o contratante anota à mão se confirmou e se já pagou
function rota_escala_situacao(): void
{
    $u = cf_usuario();
    $corpo = cf_corpo();
    $v = cf_vaga_do_pedido($corpo['id'] ?? 0, $u);
    if (!empty($v['job_id'])) {
        cf_erro(400, 'pelo_convite', 'Esta pessoa responde e recebe pela tela Trabalhos.');
    }
    $db = cf_db();
    if (isset($corpo['status']) && in_array($corpo['status'], ['convidado', 'confirmado', 'recusado'], true)) {
        $db->prepare('UPDATE escala SET status = ? WHERE id = ?')->execute([$corpo['status'], $v['id']]);
        if (!empty($v['post_id'])) {
            $db->prepare('UPDATE posts SET preenchida = ? WHERE id = ?')->execute([$corpo['status'] === 'confirmado' ? 1 : 0, $v['post_id']]);
        }
    }
    if (array_key_exists('pago', $corpo)) {
        $db->prepare('UPDATE escala SET pago = ? WHERE id = ?')->execute([!empty($corpo['pago']) ? 1 : 0, $v['id']]);
    }
    cf_ok();
}

function rota_escala_remover(): void
{
    $u = cf_usuario();
    $v = cf_vaga_do_pedido(cf_corpo()['id'] ?? 0, $u);
    cf_vaga_liberar($v, 'vaga removida');
    $db = cf_db();
    if (!empty($v['post_id'])) {
        $db->prepare('DELETE FROM posts WHERE id = ?')->execute([$v['post_id']]);
    }
    $db->prepare('DELETE FROM escala WHERE id = ?')->execute([$v['id']]);
    cf_ok();
}

// Vaga aberta vira post no Mural (pedido estruturado: função, data, local e cachê já preenchidos)
function rota_escala_publicar(): void
{
    $u = cf_usuario();
    $corpo = cf_corpo();
    $v = cf_vaga_do_pedido($corpo['id'] ?? 0, $u);
    $db = cf_db();
    if (!empty($v['post_id'])) {
        $q = $db->prepare('SELECT 1 FROM posts WHERE id = ?');
        $q->execute([$v['post_id']]);
        if ($q->fetchColumn()) {
            cf_erro(400, 'ja_publicada', 'Esta vaga já está no Mural.');
        }
    }
    $perfil = cf_perfil_de($u['id']);
    $confiavel = in_array($u['papel'], ['admin', 'verificado'], true);
    $texto = cf_txt($corpo['texto'] ?? '', 1500);
    if (mb_strlen($texto) < 10) {
        $texto = 'Procuro ' . $v['funcao'] . ' para ' . $v['evento_nome'] . '.' . ($v['obs'] !== '' ? ' ' . $v['obs'] : '')
            . ' Toque em "Tenho interesse" e, se quiser, diga o valor que você pede.';
    }
    $c = cf_post_campos([
        'tipo' => 'freela',
        'titulo' => mb_substr($v['funcao'] . ' para ' . $v['evento_nome'], 0, 90),
        'texto' => $texto,
        'autor_nome' => '',
        'areas' => [$v['area']],
        'regiao' => cf_linha($corpo['regiao'] ?? '', 60),
        'data' => $v['evento_data'],
        'data_fim' => $v['evento_data_fim'],
        'hora' => $v['chamada'],
        'local' => $v['evento_local'],
        'valor' => (float) $v['cache'] > 0 ? 'R$ ' . number_format((float) $v['cache'], 2, ',', '.') : 'A combinar',
    ], $u, $perfil, $confiavel);
    cf_limite('post:' . $u['id'], $confiavel ? 40 : 12, 86400);
    $id = 's' . bin2hex(random_bytes(8));
    $status = $confiavel ? 'aprovado' : 'pendente';
    $hoje = cf_hoje();
    $db->prepare('INSERT INTO posts (id, usuario_id, tipo, titulo, texto, autor_nome, areas, regiao, data, data_fim, hora, local, valor,
            status, criado_em, publicado_em, expira_em, moderado_em, vaga_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        ->execute([$id, $u['id'], $c['tipo'], $c['titulo'], $c['texto'], $c['autor_nome'], $c['areas'], $c['regiao'], $c['data'], $c['data_fim'],
            $c['hora'], $c['local'], $c['valor'], $status, time(), $confiavel ? $hoje : null, $c['expira_em'], $confiavel ? time() : null, $v['id']]);
    $db->prepare('UPDATE escala SET post_id = ? WHERE id = ?')->execute([$id, $v['id']]);
    cf_ok(['post_id' => $id, 'status' => $status]);
}

// ================================================================ ocorrências (privadas do contratante)

function rota_ocorrencia_salvar(): void
{
    $u = cf_usuario();
    $corpo = cf_corpo();
    $e = cf_evento_do_pedido($corpo['evento_id'] ?? '', $u);
    $tipo = in_array($corpo['tipo'] ?? '', CF_OCORRENCIAS, true) ? $corpo['tipo'] : '';
    if ($tipo === '') {
        cf_erro(400, 'tipo', 'Escolha o tipo da ocorrência.');
    }
    $pessoaId = (int) ($corpo['pessoa_id'] ?? 0);
    $nome = cf_linha($corpo['pessoa_nome'] ?? '', 60);
    if ($pessoaId > 0) {
        $nome = cf_nome_publico($pessoaId) ?: $nome;
    }
    if ($nome === '') {
        cf_erro(400, 'pessoa', 'Diga de quem é a ocorrência.');
    }
    cf_limite('ocorrencia:' . $u['id'], 200, 86400);
    cf_db()->prepare('INSERT INTO ocorrencias (evento_id, dono_id, pessoa_id, pessoa_nome, tipo, texto, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?)')
        ->execute([$e['id'], $u['id'], $pessoaId > 0 ? $pessoaId : null, $nome, $tipo, cf_txt($corpo['texto'] ?? '', 400), time()]);
    cf_ok();
}

function rota_ocorrencia_remover(): void
{
    $u = cf_usuario();
    cf_db()->prepare('DELETE FROM ocorrencias WHERE id = ? AND dono_id = ?')->execute([(int) (cf_corpo()['id'] ?? 0), $u['id']]);
    cf_ok();
}

// ================================================================ perfil público

// Página de perfil de um membro: quem ele é, o que faz, links, reputação e histórico pelo app.
// Só para quem tem conta, e só de quem aparece na Rede ou já tem relação comigo (contato, interesse ou trabalho).
function rota_perfil_publico(): void
{
    $u = cf_usuario();
    $id = (int) ($_GET['id'] ?? 0);
    $db = cf_db();
    $q = $db->prepare('SELECT pf.*, us.foto, us.papel, us.nome AS u_nome, us.criado_em AS desde FROM usuarios us
        LEFT JOIN perfis pf ON pf.usuario_id = us.id WHERE us.id = ? AND us.papel != \'bloqueado\'');
    $q->execute([$id]);
    $p = $q->fetch();
    if (!$p) {
        cf_erro(404, 'perfil', 'Perfil não encontrado.');
    }
    $eu = $id === $u['id'];
    if (cf_bloqueei($u['id'], $id)) {
        cf_erro(403, 'voce_bloqueou', 'Você bloqueou esta pessoa. Para ver o perfil, desbloqueie.');
    }
    if (cf_bloqueei($id, $u['id'])) {
        cf_erro(404, 'perfil', 'Perfil não encontrado.');
    }
    $relacao = false;
    if (!$eu) {
        $q = $db->prepare('SELECT 1 FROM contatos WHERE (de_id = ? AND para_id = ?) OR (de_id = ? AND para_id = ?)
            UNION SELECT 1 FROM jobs WHERE (de_id = ? AND para_id = ?) OR (de_id = ? AND para_id = ?)
            UNION SELECT 1 FROM interesses i JOIN posts po ON po.id = i.post_id WHERE (i.usuario_id = ? AND po.usuario_id = ?) OR (i.usuario_id = ? AND po.usuario_id = ?)');
        $q->execute([$u['id'], $id, $id, $u['id'], $u['id'], $id, $id, $u['id'], $id, $u['id'], $u['id'], $id]);
        $relacao = (bool) $q->fetchColumn();
    }
    if (!$eu && empty($p['visivel']) && !$relacao) {
        cf_erro(404, 'perfil', 'Este perfil não está aberto na Rede.');
    }
    $p['usuario_id'] = $id;
    $p['nome'] = ($p['nome'] ?? '') !== '' ? $p['nome'] : $p['u_nome'];
    foreach (['cidade', 'uf', 'sobre'] as $c) {
        $p[$c] = $p[$c] ?? '';
    }
    foreach (['tipos', 'areas'] as $c) {
        $p[$c] = $p[$c] ?? '[]';
    }
    $p['funcoes'] = $p['funcoes'] ?? '{}';
    $cartao = cf_cartao($p);

    // Histórico pelo app: trabalhos já realizados (aceitos e com a data no passado)
    $hoje = cf_hoje();
    $feitos = function (string $coluna) use ($db, $id, $hoje): int {
        $q = $db->prepare('SELECT COUNT(*) FROM jobs WHERE ' . $coluna . ' = ? AND status IN (\'aceito\', \'cobrado\', \'pago_informado\', \'pago\') AND data <= ?');
        $q->execute([$id, $hoje]);
        return (int) $q->fetchColumn();
    };
    $q = $db->prepare('SELECT a.nota, a.comentario, a.criado_em, j.de_id, a.de_id AS quem_id, COALESCE(NULLIF(pf.nome, \'\'), us.nome) AS quem
        FROM avaliacoes a JOIN jobs j ON j.id = a.job_id JOIN usuarios us ON us.id = a.de_id LEFT JOIN perfis pf ON pf.usuario_id = us.id
        WHERE a.para_id = ? AND us.papel != \'bloqueado\'' . cf_sem_bloqueio('a.de_id', $u['id']) . ' ORDER BY a.criado_em DESC LIMIT 20');
    $q->execute([$id]);
    $avaliacoes = [];
    foreach ($q->fetchAll() as $a) {
        $avaliacoes[] = ['nota' => (int) $a['nota'], 'comentario' => $a['comentario'], 'quando' => (int) $a['criado_em'], 'quem' => $a['quem'],
            'como' => (int) $a['de_id'] === (int) $a['quem_id'] ? 'contratante' : 'freela'];
    }
    $q = $db->prepare('SELECT COUNT(*) FROM posts WHERE usuario_id = ? AND status = \'aprovado\' AND (expira_em IS NULL OR expira_em >= ?)');
    $q->execute([$id, $hoje]);
    $saida = [
        'perfil' => $cartao,
        'eu' => $eu,
        'desde' => date('Y', (int) $p['desde']),
        'trabalhos_como_freela' => $feitos('para_id'),
        'trabalhos_como_contratante' => $feitos('de_id'),
        'posts_no_ar' => (int) $q->fetchColumn(),
        'avaliacoes' => $avaliacoes,
        'pode_convidar' => cf_pode_convidar($u['id'], $id),
    ];
    // Meu histórico particular com esta pessoa (só eu vejo): quantas vezes a contratei e as ocorrências que anotei
    if (!$eu) {
        $q = $db->prepare('SELECT COUNT(*) FROM jobs WHERE de_id = ? AND para_id = ? AND status IN (\'aceito\', \'cobrado\', \'pago_informado\', \'pago\')');
        $q->execute([$u['id'], $id]);
        $comigo = (int) $q->fetchColumn();
        $q = $db->prepare('SELECT tipo, COUNT(*) AS n FROM ocorrencias WHERE dono_id = ? AND pessoa_id = ? GROUP BY tipo');
        $q->execute([$u['id'], $id]);
        $oc = $q->fetchAll(PDO::FETCH_KEY_PAIR);
        if ($comigo > 0 || $oc) {
            $saida['meu_historico'] = ['trabalhos' => $comigo, 'ocorrencias' => $oc ? array_map('intval', $oc) : new stdClass()];
        }
    }
    cf_ok($saida);
}
