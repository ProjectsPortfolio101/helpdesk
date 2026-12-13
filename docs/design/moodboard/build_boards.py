"""Builds the four ARCH-04a mood boards: one self-contained HTML file per direction.

THROWAWAY DESIGN TOOLING, not code to copy. Standard library only; installs nothing.
Usage: python3 build_boards.py   then   sh render.sh
Every contrast ratio and colour-blindness figure on the boards is computed here (colour.py).
"""
import html
import os

from colour import contrast, simulate, min_status_distance
from directions import DIRECTIONS, TENANT, TENANT_NAME, TENANT_ALSO, SYSTEM_SANS, pairs, statuses

HERE = os.path.dirname(os.path.abspath(__file__))
E = html.escape

ICONS = {
    'inbox': '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
    'users': '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    'book': '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
    'chart': '<path d="M12 20V10"/><path d="M18 20V4"/><path d="M6 20v-4"/>',
    'sliders': '<path d="M4 21v-7"/><path d="M4 10V3"/><path d="M12 21v-9"/><path d="M12 8V3"/><path d="M20 21v-5"/><path d="M20 12V3"/><path d="M2 14h4"/><path d="M10 8h4"/><path d="M18 16h4"/>',
    'bell': '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    'chat': '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
    'ticket': '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/>',
    'clock': '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    'alert': '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    'check': '<path d="M20 6 9 17l-5-5"/>',
    'search': '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    'down': '<path d="m6 9 6 6 6-6"/>',
    'clip': '<path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
    'user': '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    'x': '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    'info': '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    'smile': '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><path d="M9 9h.01"/><path d="M15 9h.01"/>',
    'meh': '<circle cx="12" cy="12" r="10"/><path d="M8 15h8"/><path d="M9 9h.01"/><path d="M15 9h.01"/>',
    'frown': '<circle cx="12" cy="12" r="10"/><path d="M16 16s-1.5-2-4-2-4 2-4 2"/><path d="M9 9h.01"/><path d="M15 9h.01"/>',
}


def ic(name, cls=''):
    return '<svg class="i %s" viewBox="0 0 24 24" aria-hidden="true">%s</svg>' % (cls, ICONS[name])


# ---------------------------------------------------------------- content (WS-09, CHT-09, CHT-12)
ROWS = [
    dict(id='nadia', type='chat', name='Nadia Rahman', ini='NR', time='10:40', state='waiting', queue='Support',
         wait='2 min', pre='Hi, my parcel says delivered but it is not here', unread=1),
    dict(id='v4821', type='chat', name='Visitor 4821', ini='V', time='10:42', state='waiting', queue='Billing',
         wait='under 1 min', pre='Is there a student discount?', unread=1),
    dict(id='tom', type='chat', name='Tom Baker', ini='TB', time='10:44', state='agent', agent='You',
         pre='Where is my order?', sel=True),
    dict(id='elena', type='chat', name='Elena Rossi', ini='ER', time='10:43', state='agent', agent='You',
         pre='Do you ship to Italy?', unread=3),
    dict(id='oliver', type='chat', name='Oliver Grant', ini='OG', time='10:39', state='agent', agent='Lee',
         pre='Thanks, that worked.'),
    dict(id='t101', type='ticket', name='Refund for order 5521 not received', ini='ML', time='10:31',
         meta='#101 · Maya Lindqvist · Email', sla='due', sla_text='Due in 40 min', lead=('40 min', 'left')),
    dict(id='t98', type='ticket', name='Cannot sign in after password reset', ini='DO', time='10:12',
         meta='#98 · Daniel Osei · Web form', sla='over', sla_text='Overdue 2 h', lead=('2 h', 'overdue')),
    dict(id='t97', type='ticket', name='Change delivery address for order 5460', ini='HS', time='09:57',
         meta='#97 · Hana Suzuki · Email'),
]
MORE = [
    dict(id='t95', type='ticket', name='Invoice shows the wrong VAT number', ini='AT', time='09:40',
         meta='#95 · Aiko Tanaka · Email', sla='due', sla_text='Due in 3 h', lead=('3 h', 'left')),
    dict(id='t94', type='ticket', name='Parcel arrived damaged', ini='SO', time='09:22', meta='#94 · Samuel Okoye · Web form'),
    dict(id='t93', type='ticket', name='Discount code not accepted at checkout', ini='LF', time='09:05',
         meta='#93 · Lucia Fernández · Email'),
    dict(id='t92', type='ticket', name='Where can I find my invoice?', ini='NW', time='08:51', meta='#92 · Noah Williams · Email'),
    dict(id='t91', type='ticket', name='Exchange size M for size L', ini='FK', time='08:30', meta='#91 · Fatima Khan · Web form'),
    dict(id='t90', type='ticket', name='Gift card balance looks wrong', ini='BC', time='08:12', meta='#90 · Ben Carter · Email'),
]
BY_ID = {r['id']: r for r in ROWS}


def badge(kind, text, icon=None):
    return '<span class="badge %s">%s%s</span>' % (kind, ic(icon, 's14') if icon else '', E(text))


def row(d, r, sel=None):
    style = d['row_style']
    sel = r.get('sel') if sel is None else sel
    unread = r.get('unread', 0)
    cls = 'row' + (' sel' if sel else '') + (' unread' if unread else '')
    typ = ic('chat' if r['type'] == 'chat' else 'ticket', 's16 ti')
    typ_word = '<span class="vh">%s: </span>' % ('Chat' if r['type'] == 'chat' else 'Ticket')
    count = '<span class="badge count">%d<span class="vh"> unread</span></span>' % unread if unread > 1 else ''
    time = '<span class="time num">%s</span>' % r['time']
    # second line
    if r['type'] == 'chat':
        if r['state'] == 'waiting':
            full = 'Waiting · %s · %s' % (r['queue'], r['wait'])
            short = 'Waiting · %s' % r['queue']
            st = '<span class="badge neutral">%s</span>' % r['queue'] if style == 'clock' else badge('warn', full, 'clock')
        else:
            st = '<span class="badge neutral">%s%s</span>' % (ic('user', 's14'), r['agent'])
        l2 = st + '<span class="pre ell">%s</span>' % E(r['pre'])
    else:
        sla = ''
        if r.get('sla') and style != 'clock':
            sla = badge('warn' if r['sla'] == 'due' else 'danger', r['sla_text'], 'clock' if r['sla'] == 'due' else 'alert')
        l2 = '<span class="pre ell">%s</span>%s' % (E(r['meta']), sla)
    lead = ''
    if style == 'clock':
        if r['type'] == 'chat' and r['state'] == 'waiting':
            n, u, k = r['wait'].replace('under ', '<'), 'waiting', 'warn'
        elif r.get('sla'):
            n, u = r['lead']
            k = 'warn' if r['sla'] == 'due' else 'danger'
        else:
            n, u, k = r['time'], '', 'quiet'
        num, _, unit = n.partition(' ')
        lead = ('<div class="lead %s"><span class="n mono num">%s<small>%s</small></span><span class="u">%s</span></div>'
                % (k, E(num), unit, u))
        time = ''
    elif style == 'avatar':
        lead = '<div class="lead"><span class="av">%s</span></div>' % r['ini']
    return ('<div class="%s">%s<div class="rb"><div class="l1">%s%s<span class="name ell">%s</span>%s%s</div>'
            '<div class="l2">%s</div></div></div>') % (cls, lead, typ, typ_word, E(r['name']), count, time, l2)


def msg(kind, who, time, text, status=None):
    label = '<span class="notelab">Internal note</span>' if kind == 'note' else ''
    st = '<span class="st">%s%s</span>' % (ic('check', 's14'), status) if status else ''
    return ('<div class="msg %s"><div class="meta">%s<b>%s</b><span class="num mt">%s</span>%s</div><p>%s</p></div>'
            % (kind, label, who, time, st, E(text)))


def tabs(items, cls='tabs'):
    out = ['<div class="%s" role="tablist">' % cls]
    for i, (label, n) in enumerate(items):
        nn = ' <span class="n num">%s</span>' % n if n else ''
        out.append('<span class="tab%s" role="tab" aria-selected="%s">%s%s</span>'
                   % (' on' if i == 0 else '', 'true' if i == 0 else 'false', label, nn))
    out.append('</div>')
    return ''.join(out)


def composer(d):
    return ('<div class="composer">' + tabs([('Reply', ''), ('Internal note', '')], 'tabs mode')
            + '<div class="ta">Reply to Tom…</div><div class="tools"><span class="btn ghost sm">Macros</span>'
            '<span class="btn ghost sm">Articles</span><span class="btn ghost sm">%sAttach</span>'
            '<span class="hint">Enter to send</span><span class="btn primary sm">Send</span></div></div>' % ic('clip', 's16'))


THREAD = [
    ('visitor', 'Tom Baker', '10:38', 'Where is my order? It was due on Monday.', None),
    ('notice', 'You joined the chat · 10:39'),
    ('agent', 'You', '10:40', 'Hi Tom, I’m Aisha. Let me check that for you. What is the order number?', 'Sent'),
    ('visitor', 'Tom Baker', '10:42', '5521. My email is tom@example.com if you need it.', None),
    ('note', 'You', '10:43', 'Courier shows it left the depot today. Lee, is this the same driver as ticket #101?', None),
    ('agent', 'You', '10:44', 'Thanks Tom. It left the depot this morning and should reach you tomorrow.', 'Sent'),
    ('visitor', 'Tom Baker', '10:45', 'Great, thank you.', None),
]


def thread():
    out = []
    for m in THREAD:
        if m[0] == 'notice':
            out.append('<div class="notice">%s</div>' % m[1])
        else:
            out.append(msg(*m))
    return ''.join(out)


def inbox_list(d, rows):
    chats = ''.join(row(d, r) for r in rows if r['type'] == 'chat')
    tickets = ''.join(row(d, r) for r in rows if r['type'] == 'ticket')
    return '''<section class="list surf" aria-label="Inbox">
   <div class="list-head">
    <div class="title-row"><h2 class="lt ell">Unassigned in my group</h2>%(down)s<span class="grow"></span><span class="btn secondary sm">New ticket</span></div>
    <div class="input">%(search)s<span>Search</span><span class="kbd mono">Ctrl K</span></div>
    %(tabs)s
   </div>
   <div class="group-h"><h3>Chats</h3><span>2 waiting · longest 2 min</span></div>
   %(chats)s
   <div class="group-h"><h3>Tickets</h3><span>Sort: Updated</span></div>
   %(tickets)s
  </section>''' % dict(down=ic('down', 's16'), search=ic('search', 's16'),
                       tabs=tabs([('All', '17'), ('Chats', '5'), ('Tickets', '12'), ('Ended', '')]),
                       chats=chats, tickets=tickets)


def app(d):
    rail_items = [('inbox', 'Inbox', True), ('users', 'Customers', False), ('book', 'Knowledge base', False),
                  ('chart', 'Reports', False), ('sliders', 'Settings', False)]
    rail = ''.join('<span class="rail-item%s" aria-label="%s">%s%s</span>'
                   % (' on' if on else '', n, ic(i), '<span class="badge count rb2">2</span>' if on else '')
                   for i, n, on in rail_items)
    return '''
<div class="app L-%(layout)s">
 <nav class="rail" aria-label="Main">%(rail)s<span class="sp"></span><span class="rail-item" aria-label="Notifications">%(bell)s</span>
  <span class="me"><span class="av sm">AK</span><span class="me-s"><i class="dot"></i>Online</span></span></nav>
 <div class="work">
  %(list)s
  <section class="conv" aria-label="Chat with Tom Baker">
   <div class="ctabs" role="tablist"><span class="ctab on" role="tab" aria-selected="true">%(chat)s<span>Tom Baker</span></span><span class="ctab" role="tab" aria-selected="false">%(chat)s<span>Elena Rossi</span><span class="badge count">3<span class="vh"> unread</span></span></span></div>
   <div class="convcard surf">
    <div class="conv-head"><div class="tr"><h1>Tom Baker</h1><span class="btn secondary sm">Create ticket</span><span class="btn secondary sm">End chat</span></div>
     <dl class="facts"><div><dt>With</dt><dd>You</dd></div><div><dt>Queue</dt><dd>Support</dd></div><div><dt>Started</dt><dd class="num">10:38</dd></div><div><dt>Visitor</dt><dd><i class="dot"></i> Online</dd></div></dl></div>
    <div class="thread">%(thread)s</div>
   </div>
  </section>
  <aside class="panel" aria-label="Visitor">
   <div class="pcard surf"><h2 class="ph">Visitor</h2>
    <div class="link"><p>This email belongs to <b>Tom Baker</b>. Link?</p><div class="acts"><span class="btn primary sm">Link</span><span class="btn secondary sm">Not the same person</span></div></div>
    <dl class="kv"><dt>Name</dt><dd>Tom Baker</dd><dt>Email</dt><dd>tom@example.com</dd><dt>On page</dt><dd>shop.example.com/orders/5521</dd></dl></div>
   <div class="pcard surf"><h2 class="ph">Earlier chats</h2><p class="sec">2 earlier chats from this browser</p><p class="sec"><a>28 Nov</a> Is the blue one in stock?</p><p class="sec"><a>3 Nov</a> Discount code</p></div>
  </aside>
 </div>
</div>''' % dict(layout=d['layout'], rail=rail, bell=ic('bell'), list=inbox_list(d, ROWS), chat=ic('chat', 's16'), thread=thread())


def widget(d):
    faces = [('smile', 'Great', True), ('meh', 'Okay', False), ('frown', 'Not good', False)]
    fb = ''.join('<span class="face%s" role="radio" aria-checked="%s">%s<span>%s</span>%s</span>'
                 % (' on' if on else '', 'true' if on else 'false', ic(i), n, ic('check', 's14 tick') if on else '')
                 for i, n, on in faces)
    return '''
<div class="widget" style="--tenant:%(tenant)s">
 <header class="w-head"><span class="w-av">A</span><span class="w-t"><b>%(name)s</b><span>Chat with Aisha</span></span><span class="w-x" aria-label="Close chat">%(x)s</span></header>
 <div class="w-thread">
  <div class="w-msg agent"><span class="w-who">Aisha · 10:44</span><p>It left the depot this morning and should reach you tomorrow.</p></div>
  <div class="w-msg mine"><p>Great, thank you.</p></div>
  <div class="w-notice">Aisha ended the chat · 10:51</div>
  <div class="w-rate" role="group" aria-label="How was this chat?"><h2>How was this chat?</h2>
   <div class="faces" role="radiogroup">%(faces)s</div>
   <div class="w-send"><div class="w-ta">Add a comment (optional)</div><span class="w-btn">Send rating</span></div></div>
 </div>
 <footer class="w-foot"><div class="w-in">Write a message to start a new chat</div></footer>
</div>''' % dict(tenant=TENANT, name=TENANT_NAME, x=ic('x'), faces=fb)


# ---------------------------------------------------------------- board parts
def part_palette(d):
    t = d['t']
    sw = [('Background', t['bg'], None), ('Surface', t['surface'], None), ('Text', t['text'], None),
          ('Muted text', t['muted'], None), ('Accent', t['accent'], None), ('Accent text', t['accent_text'], t['accent']),
          ('Border', t['border'], None), ('Field border', t['control'], None),
          ('Success', t['success_fg'], t['success_bg']), ('Warning', t['warn_fg'], t['warn_bg']),
          ('Danger', t['danger_fg'], t['danger_bg']), ('Info', t['info_fg'], t['info_bg'])]
    cells = []
    for role, fg, bg in sw:
        if bg:
            block = '<span class="blk" style="background:%s;color:%s">Aa</span>' % (bg, fg)
            hexs = '%s on %s' % (fg, bg)
        else:
            block = '<span class="blk" style="background:%s"></span>' % fg
            hexs = fg
        cells.append('<div class="sw">%s<b>%s</b><code>%s</code></div>' % (block, role, hexs))
    rows = []
    for label, fg, bg, need in pairs(d):
        r = contrast(fg, bg)
        ok = r >= need
        sample = ('<span class="smp" style="background:%s;color:%s">Aa</span>' % (bg, fg) if need > 3
                  else '<span class="smp" style="background:%s;box-shadow:inset 0 0 0 2px %s"></span>' % (bg, fg))
        rows.append('<div class="pair%s">%s<span class="pl">%s</span><span class="pr">%.1f%s</span></div>'
                    % ('' if ok else ' bad', sample, label, int(r * 10) / 10.0, '' if ok else ' under AA'))
    cvd = []
    words = {'success': 'Open', 'warning': 'Due soon', 'danger': 'Overdue', 'info': 'Info'}
    for kind, label in (('normal', 'Full colour vision'), ('protanopia', 'Protanopia'),
                        ('deuteranopia', 'Deuteranopia'), ('tritanopia', 'Tritanopia')):
        chips = ''.join('<span class="cv" style="background:%s;color:%s">%s</span>'
                        % (simulate(bg, kind), simulate(fg, kind), words[k]) for k, (fg, bg) in statuses(d).items())
        dist, pair = min_status_distance(statuses(d), kind)
        cvd.append('<div class="cvr"><span class="cl">%s</span>%s<span class="cd%s">%d</span></div>'
                   % (label, chips, '' if dist >= 10 else ' bad', int(dist)))
    return ('<div class="lab">2 Palette, with the contrast of every text pair</div><div class="sws">%s</div>'
            '<div class="lab l2">Contrast (AA: 4.5 text, 3 borders and focus). A failure is marked red</div><div class="pairs">%s</div>'
            '<div class="lab l2">Colour blindness: status colours, closest pair ΔE (pass: 10+)</div>%s'
            % (''.join(cells), ''.join(rows), ''.join(cvd)))


def part_type(d):
    ty = d['type']
    samples = [('title', 'Page title', 'Order 5521 refund'), ('section', 'Section title', 'Earlier chats'),
               ('body', 'Body', 'Hi Tom, I’m Aisha. Let me check.'),
               ('small', 'Small', 'Waiting · Support · 2 min'), ('code', 'Code', '#101 tom@example.com 10:42')]
    out = ['<div class="lab">3 Type</div><div class="fam d"><b>%s</b></div><p class="dep">%s</p>'
           % (d['family_name'], d['dependency'])]
    for key, label, text in samples:
        size, line, weight = ty[key]
        out.append('<div class="spec"><span class="cap">%s · %d/%s px · %d%s</span><div class="d t-%s">%s</div></div>'
                   % (label, size, ('%g' % line), weight, ' · ' + d['mono_name'] if key == 'code' else '', key, E(text)))
    return ''.join(out)


def part_shape(d):
    t = d['t']
    bars = ''.join('<span class="sp-i"><i style="width:%dpx"></i>%d</span>' % (s, s) for s in d['spacing'])
    return ('<div class="lab">4 Shape and depth</div><div class="shape-bg d"><div class="shape-card surf-card">'
            '<b class="t-section">Card</b>'
            '<div class="sh-row"><span class="btn secondary sm focus">Focused</span><span class="input sm">Field</span></div>'
            '</div></div><p class="dep">Corner %d px · border 1 px %s · shadow %s · controls %d px · focus ring 2 px</p>'
            '<div class="sp-row">%s<span class="sp-n">Spacing, px</span></div>'
            % (d['radius'], t['border'], d['shadow_text'], d['control_h'], bars))


def part_rows(d):
    rows = row(d, BY_ID['nadia'], sel=False) + row(d, BY_ID['oliver'], sel=False) + row(d, BY_ID['t101'], sel=False)
    b = ''.join('<div class="bor"><b>%s</b> %s <span class="src">%s</span></div>' % (E(n), E(w), E(s)) for n, w, s in d['borrows'])
    return ('<div class="lab">5 Inbox rows: waiting chat, chat with an agent, ticket with an SLA badge (%d px each)</div>'
            '<div class="d rows-demo"><div class="list surf demo">%s</div></div>'
            '<div class="lab l2">5 Buttons: primary, secondary, destructive</div>'
            '<div class="d btn-demo"><span class="btn primary">Create ticket</span><span class="btn secondary">End chat</span>'
            '<span class="btn destructive">Delete chat</span></div>'
            '<div class="lab l2">7 Borrows from</div>%s' % (d['row_h'], rows, b))


def part_msgs(d):
    m = (msg('visitor', 'Tom Baker', '10:42', '5521. My email is tom@example.com if you need it.')
         + msg('agent', 'You', '10:44', 'Thanks Tom. It left the depot this morning.', 'Sent')
         + msg('note', 'You', '10:43', 'Same driver as ticket #101?'))
    badges = (badge('warn', 'Waiting · Support · 2 min', 'clock') + badge('warn', 'Due in 40 min', 'clock')
              + badge('danger', 'Overdue 2 h', 'alert') + badge('ok', 'Open', 'check')
              + '<span class="badge neutral">Pending</span>' + badge('info', 'Lee has this chat', 'info')
              + '<span class="badge neutral">%sLee</span>' % ic('user', 's14')
              + '<span class="badge count">3</span><span class="badge plain"><i class="dot"></i>Online</span>')
    return ('<div class="lab">5 Messages: visitor, agent, internal note</div><div class="d msg-demo surf-flat"><div class="thread">%s</div></div>'
            '<div class="lab l2">5 Composer</div><div class="d comp-demo surf-flat">%s</div>'
            '<div class="lab l2">5 Badges</div><div class="d badge-demo">%s</div>' % (m, composer(d), badges))


def part_widget(d):
    chips = []
    for c in TENANT_ALSO:
        r = contrast('#FFFFFF', c)
        chips.append('<span class="tc"><i style="background:%s">%s</i><span class="%s">%.1f%s</span></span>'
                     % (c, c, '' if r >= 4.5 else 'bad', int(r * 10) / 10.0, '' if r >= 4.5 else ' fails'))
    return ('<div class="lab">6 Visitor widget at 375 px, tenant colour %s (crop, real scale)</div>'
            '<div class="w-crop d">%s</div><div class="tcs"><span class="tcl">Also tried, white text:</span>%s</div>'
            % (TENANT, widget(d), ''.join(chips)))


# ---------------------------------------------------------------- styles
BOARD_CSS = '''
*{box-sizing:border-box}
html,body{margin:0}
body{width:1600px;height:1200px;overflow:hidden;background:#fff;position:relative;color:#1a1a1a;font-family:__SYS__;font-size:12px;line-height:16px;-webkit-font-smoothing:antialiased}
h1,h2,h3,p,dl,dd,dt{margin:0;padding:0;font-size:inherit;font-weight:inherit}
.cell{position:absolute;overflow:hidden}
.lab{font:600 11px/16px __SYS__;color:#555;height:16px;margin-bottom:6px;white-space:nowrap}
.lab.l2{margin-top:12px}
.vh{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.ell{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.num{font-variant-numeric:tabular-nums}
.grow{flex:1}
/* 1 header */
.hd{display:flex;gap:32px;align-items:flex-start;border-bottom:1px solid #d9d9d9}
.hd h1{font-size:32px;line-height:38px;white-space:nowrap}
.hd .idea{font:400 15px/21px __SYS__;color:#1a1a1a;flex:1;max-width:760px;padding-top:1px}
.hd .facts-b{display:grid;grid-template-columns:auto auto;gap:1px 12px;font:400 11px/14px __SYS__;color:#555;white-space:nowrap}
.hd .facts-b b{color:#1a1a1a;font-weight:600}
/* 2 palette */
.sws{display:grid;grid-template-columns:repeat(3,1fr);gap:8px 8px}
.sw{display:grid;grid-template-rows:24px 14px 13px;font:400 10.5px/13px __SYS__;color:#555}
.sw .blk{border:1px solid #c9c9c9;border-radius:3px;display:flex;align-items:center;padding:0 6px;font:600 12px/1 __SYS__}
.sw b{font:600 11px/14px __SYS__;color:#1a1a1a;margin-top:1px}
.sw code{font:400 10px/13px __MONO__;color:#555;white-space:nowrap}
.pairs{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:3px 12px}
.pair{display:flex;align-items:center;gap:6px;height:18px;min-width:0;font:400 10.5px/14px __SYS__;color:#1a1a1a;white-space:nowrap}
.pair .smp{width:26px;height:16px;border:1px solid #c9c9c9;border-radius:3px;font:600 10px/14px __SYS__;text-align:center;flex:none}
.pair .pl{flex:1;overflow:hidden;text-overflow:ellipsis}
.pair .pr{font:500 10.5px/14px __MONO__}
.pair .pm{font:600 9.5px/14px __SYS__;color:#555;width:20px}
.pair.bad .pr,.bad{color:#B42318!important;font-weight:700}
.cvr{display:flex;align-items:center;gap:5px;height:21px;font:400 10.5px/14px __SYS__}
.cvr .cl{width:104px;color:#1a1a1a}
.cvr .cv{font:500 10.5px/16px __SYS__;padding:0 7px;border-radius:9999px;white-space:nowrap}
.cvr .cd{margin-left:auto;font:500 10.5px/14px __MONO__;color:#1a1a1a}
/* 3 type */
.fam{font-size:14px;line-height:20px;color:#1a1a1a;white-space:nowrap}.fam b{font-weight:600}
.dep{font:400 10.5px/14px __SYS__;color:#555;margin:3px 0 0}
.spec{margin-top:7px}
.spec .cap{font:400 10.5px/14px __SYS__;color:#555;display:block}
.spec .d{color:var(--text);white-space:nowrap;overflow:hidden}
/* 4 shape */
.shape-bg{background:var(--bg);padding:12px;border-radius:3px}
.sp-n{font:400 10.5px/13px __SYS__;color:#555;margin-left:4px;align-self:flex-start;white-space:nowrap}
.shape-card{padding:var(--card-pad)}
.sh-row{display:flex;gap:14px;margin-top:10px;align-items:center}
.sp-row{display:flex;gap:10px;align-items:flex-end;margin-top:8px}
.sp-i{display:flex;flex-direction:column;align-items:center;gap:2px;font:400 10px/12px __MONO__;color:#555}
.sp-i i{display:block;height:14px;background:#1a1a1a}
/* 5 demos */
.btn-demo{display:flex;gap:12px}
.badge-demo{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.msg-demo .thread{padding:0}
.comp-demo .composer{border-top:0;padding:0}
/* 7 borrows */
.bor{font:400 11.5px/15px __SYS__;color:#1a1a1a;margin-bottom:6px}
.bor b{font-weight:600}
.bor .src{display:block;color:#555;font-size:10.5px;line-height:14px}
/* crops */
.crop{width:1161px;height:462px;overflow:hidden;outline:1px solid #c9c9c9;outline-offset:-1px;position:relative}
.w-crop{width:375px;height:424px;overflow:hidden;outline:1px solid #c9c9c9;outline-offset:-1px}
.tcs{display:flex;align-items:flex-start;gap:6px;margin-top:6px;font:400 10px/12px __SYS__;color:#555}
.tcs .tcl{width:60px;line-height:12px}
.tc{display:flex;flex-direction:column;gap:1px;align-items:flex-start}
.tc i{font:500 9.5px/18px __MONO__;font-style:normal;color:#fff;width:56px;height:18px;border-radius:3px;text-align:center;display:block}
.tc span{font:400 9.5px/12px __MONO__;color:#555;white-space:nowrap}
'''

DIR_CSS = '''
.d{font-family:var(--font);font-size:var(--fs-body);line-height:var(--lh-body);color:var(--text)}
.d .mono,.d.mono{font-family:var(--mono)}
.muted{color:var(--muted)}
.t-title{font:var(--w-title) var(--fs-title)/var(--lh-title) var(--font-title);letter-spacing:var(--track)}
.t-section{font:var(--w-section) var(--fs-section)/var(--lh-section) var(--font-title)}
.t-body{font:var(--w-body) var(--fs-body)/var(--lh-body) var(--font)}
.t-small{font:var(--w-small) var(--fs-small)/var(--lh-small) var(--font)}
.t-code{font:var(--w-code) var(--fs-code)/var(--lh-code) var(--mono)}
.sec{font-size:var(--fs-small);line-height:var(--lh-small)}
svg.i{width:20px;height:20px;stroke:currentColor;stroke-width:1.8;fill:none;stroke-linecap:round;stroke-linejoin:round;flex:none}
svg.i.s16{width:16px;height:16px}svg.i.s14{width:14px;height:14px}
.dot{width:8px;height:8px;border-radius:9999px;background:var(--success-fg);display:inline-block;flex:none}
.surf{background:var(--surface)}
.surf-card{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);box-shadow:var(--shadow)}
.surf-flat{background:var(--surface)}
.focus{outline:2px solid var(--ring);outline-offset:2px}
/* controls */
.btn{height:var(--control-h);padding:0 16px;border-radius:var(--radius-btn);border:1px solid transparent;font:500 14px/1 var(--font);display:inline-flex;align-items:center;gap:6px;white-space:nowrap;color:var(--text);flex:none}
.btn.sm{height:var(--control-sm);padding:0 12px}
.btn.primary{background:var(--accent);color:var(--accent-text)}
.btn.secondary{background:var(--surface);border-color:var(--control)}
.btn.destructive{background:var(--destructive);color:#fff}
.btn.ghost{padding:0 8px}
.input{height:var(--control-h);border:1px solid var(--control);border-radius:var(--radius-btn-in);background:var(--surface);padding:0 12px;display:flex;align-items:center;gap:8px;font-size:14px;color:var(--muted)}
.input.sm{height:var(--control-sm);width:110px}
.kbd{margin-left:auto;font-size:12px;border:1px solid var(--border);border-radius:var(--radius-sm);padding:0 6px;line-height:18px}
.badge{display:inline-flex;align-items:center;gap:4px;font-size:12px;line-height:16px;font-weight:500;border-radius:9999px;padding:2px 8px;white-space:nowrap;flex:none}
.badge.warn{background:var(--warn-bg);color:var(--warn-fg)}
.badge.danger{background:var(--danger-bg);color:var(--danger-fg)}
.badge.ok{background:var(--success-bg);color:var(--success-fg)}
.badge.info{background:var(--info-bg);color:var(--info-fg)}
.badge.neutral{background:var(--neutral-bg);color:var(--neutral-fg)}
.badge.plain{padding:2px 0;gap:6px;color:var(--text)}
.badge.count{background:var(--accent);color:var(--accent-text);min-width:20px;justify-content:center;padding:2px 6px}
.tabs{display:flex;background:var(--bg);border-radius:var(--radius);padding:4px;gap:4px}
.tab{flex:1;height:36px;border-radius:var(--radius-sm);display:flex;align-items:center;justify-content:center;gap:6px;font-size:14px;font-weight:500;color:var(--muted);white-space:nowrap;padding:0 8px;border:1px solid transparent}
.tab.on{background:var(--surface);color:var(--text);border-color:var(--control)}
.tab .n{font-weight:400}
.tabs.mode{align-self:flex-start;display:inline-flex}.tabs.mode .tab{flex:none;padding:0 12px}
/* rows */
.list{display:flex;flex-direction:column;min-width:0;overflow:hidden}
.list.demo{width:var(--list-w);border:1px solid var(--border);border-radius:var(--radius)}
.list.demo .row:last-child{border-bottom:0}
.list-head{padding:16px 16px 12px;display:flex;flex-direction:column;gap:12px}
.title-row{display:flex;align-items:center;gap:6px;height:var(--control-sm)}
.lt{font:var(--w-section) var(--fs-section)/var(--lh-section) var(--font-title)}
.group-h{height:32px;padding:0 16px;display:flex;align-items:center;justify-content:space-between;background:var(--surface2);font-size:13px;color:var(--muted);border-top:1px solid var(--border);border-bottom:1px solid var(--border);flex:none}
.group-h h3{font-size:13px;font-weight:600;color:var(--text)}
.row{position:relative;height:var(--row-h);padding:0 16px;display:flex;align-items:center;gap:12px;border-bottom:1px solid var(--border);flex:none}
.row .rb{flex:1;min-width:0;display:flex;flex-direction:column;gap:6px}
.row .l1{display:flex;align-items:center;gap:8px}
.row .l2{display:flex;align-items:center;gap:8px;font-size:14px;line-height:20px;color:var(--muted)}
.row .name{font-weight:500;flex:1}
.row.unread .name{font-weight:600}
.row .time{font-size:12px;font-weight:500;color:var(--muted);flex:none}
.row .pre{flex:1}
.row .ti{color:var(--muted)}
.row.sel{background:var(--accent-soft);box-shadow:inset 0 0 0 1px var(--sel-border)}
.row.sel::before{content:"";position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--accent)}
.av{width:40px;height:40px;border-radius:9999px;background:var(--neutral-bg);color:var(--neutral-fg);display:grid;place-items:center;font-size:14px;font-weight:600;flex:none}
.av.sm{width:32px;height:32px;font-size:12px}
/* messages */
.thread{display:flex;flex-direction:column;gap:10px;padding:14px 20px}
.msg{border-radius:var(--radius-bubble);padding:8px 12px;background:var(--surface2)}
.msg.agent{background:var(--surface);border:1px solid var(--border);margin-left:32px}
.msg.note{background:var(--note-bg);border:1px solid var(--note-border);margin-left:32px}
.msg .meta{display:flex;gap:8px;align-items:center;font-size:13px;line-height:18px;color:var(--muted)}
.msg .meta b{color:var(--text);font-weight:500}
.msg .notelab{font-weight:600;color:var(--warn-fg)}
.msg .st{margin-left:auto;display:inline-flex;gap:4px;align-items:center}
.notice{text-align:center;font-size:13px;line-height:18px;color:var(--muted)}
.composer{border-top:1px solid var(--border);padding:12px 16px 12px;display:flex;flex-direction:column;gap:8px}
.ta{min-height:52px;border:1px solid var(--control);border-radius:var(--radius-btn-in);padding:8px 12px;background:var(--surface);color:var(--muted)}
.tools{display:flex;align-items:center;gap:2px}
.tools .hint{margin-left:auto;font-size:12px;color:var(--muted);margin-right:8px;white-space:nowrap}
/* app shell, 1280 px */
.app{width:1280px;height:760px;display:flex;background:var(--bg)}
.rail{width:var(--rail-w);flex:none;background:var(--surface);border-right:1px solid var(--border);display:flex;flex-direction:column;align-items:center;padding:16px 0 12px;gap:8px}
.rail .sp{flex:1}
.rail-item{position:relative;width:44px;height:44px;border-radius:var(--radius);display:grid;place-items:center;color:var(--muted)}
.rail-item.on{background:var(--accent-soft);color:var(--accent-strong)}
.rail-item.on::before{content:"";position:absolute;left:calc((var(--rail-w) - 44px) / -2);top:8px;bottom:8px;width:3px;border-radius:0 3px 3px 0;background:var(--accent)}
.rb2{position:absolute;top:-6px;left:26px}
.me{display:flex;flex-direction:column;align-items:center;gap:2px;font-size:12px}
.me-s{display:flex;align-items:center;gap:4px}
.work{flex:1;min-width:0;display:grid;grid-template-columns:var(--list-w) minmax(0,1fr) var(--panel-w);gap:var(--gap);padding:var(--gap)}
.L-cards .list,.L-cards .convcard,.L-cards .pcard{border:1px solid var(--border);border-radius:var(--radius);box-shadow:var(--shadow)}
.L-panes .list{border-right:1px solid var(--border)}
.L-panes .panel{border-left:1px solid var(--border);background:var(--surface)}
.L-panes .pcard{border-bottom:1px solid var(--border)}
.conv{display:flex;flex-direction:column;gap:8px;min-width:0}
.L-panes .conv{gap:0;background:var(--surface)}
.ctabs{display:flex;gap:4px;height:36px;flex:none}
.L-panes .ctabs{padding:8px 16px 0;height:44px;border-bottom:1px solid var(--border)}
.ctab{height:36px;padding:0 12px;border-radius:var(--radius);border:1px solid var(--border);background:var(--surface);display:flex;align-items:center;gap:6px;font-size:14px;color:var(--muted);position:relative;white-space:nowrap}
.ctab.on{background:var(--accent-soft);border-color:var(--sel-border);color:var(--accent-strong);font-weight:500}
.ctab.on::after{content:"";position:absolute;left:8px;right:8px;bottom:0;height:3px;border-radius:3px 3px 0 0;background:var(--accent)}
.convcard{flex:1;display:flex;flex-direction:column;min-height:0;overflow:hidden}
.conv-head{padding:16px 20px 12px;border-bottom:1px solid var(--border);display:flex;flex-direction:column;gap:8px}
.conv-head .tr{display:flex;align-items:center;gap:8px}
.conv-head h1{font:var(--w-title) var(--fs-h1c)/1.3 var(--font-title);letter-spacing:var(--track);flex:1}
.facts{display:flex;flex-wrap:wrap;gap:4px 16px;font-size:14px;line-height:20px}
.facts div{display:flex;gap:6px;align-items:center}
.facts dt{font-size:13px;color:var(--muted)}
.facts dd{display:flex;align-items:center;gap:6px}
.panel{display:flex;flex-direction:column;gap:var(--gap);min-width:0}
.pcard{padding:var(--card-pad);display:flex;flex-direction:column;gap:10px}
.ph{font:var(--w-section) var(--fs-section)/var(--lh-section) var(--font-title)}
.link{background:var(--accent-soft);border:1px solid var(--sel-border);border-radius:var(--radius);padding:12px;display:flex;flex-direction:column;gap:8px;font-size:14px;line-height:20px}
.link .acts{display:flex;gap:8px}
.kv{display:grid;grid-template-columns:72px 1fr;gap:6px 8px;font-size:14px;line-height:20px}
.kv dt{font-size:13px;color:var(--muted)}
.kv dd{overflow-wrap:anywhere}
.panel a{color:var(--accent);text-decoration:underline}
/* widget, 375 px, system font, tenant colour */
.widget{width:375px;height:600px;background:var(--surface);display:flex;flex-direction:column;font-family:__SYS__;font-size:15px;line-height:22px;color:var(--text)}
.w-head{background:var(--tenant);color:#fff;height:60px;display:flex;align-items:center;gap:12px;padding:0 8px 0 16px;flex:none}
.w-av{width:36px;height:36px;border-radius:9999px;background:#fff;color:var(--tenant);display:grid;place-items:center;font-weight:700;font-size:15px}
.w-t{display:flex;flex-direction:column;flex:1;line-height:19px}.w-t b{font-weight:600;font-size:16px}.w-t span{font-size:13px}
.w-x{width:44px;height:44px;display:grid;place-items:center}
.w-thread{flex:1;padding:14px 16px;display:flex;flex-direction:column;gap:10px;background:var(--w-bg)}
.w-msg{max-width:288px;padding:9px 13px;border-radius:var(--radius-wbubble)}
.w-msg.agent{background:var(--w-agent);border:var(--w-agent-border);align-self:flex-start}
.w-msg.mine{background:var(--tenant);color:#fff;align-self:flex-end}
.w-who{display:block;font-size:12px;line-height:16px;color:var(--muted)}
.w-notice{text-align:center;font-size:13px;line-height:18px;color:var(--muted);padding:2px 0}
.w-rate{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-widget);padding:14px;display:flex;flex-direction:column;gap:10px;box-shadow:var(--shadow)}
.w-rate h2{font-weight:600;font-size:16px;line-height:22px}
.faces{display:flex;gap:8px}
.face{flex:1;min-height:56px;border:1px solid var(--control);border-radius:var(--radius-wbubble);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-size:13px;line-height:16px;font-weight:500;position:relative;background:var(--surface)}
.face.on{border:2px solid var(--text);background:var(--surface2)}
.face .tick{position:absolute;top:5px;right:6px}
.w-send{display:flex;gap:8px}
.w-ta{flex:1;white-space:nowrap;overflow:hidden;height:44px;border:1px solid var(--control);border-radius:var(--radius-wbubble);padding:10px 12px;color:var(--muted);font-size:14px;background:var(--surface)}
.w-btn{flex:none;height:44px;padding:0 14px;border-radius:var(--radius-wbtn);background:var(--tenant);color:#fff;font-weight:600;font-size:15px;display:inline-flex;align-items:center}
.w-foot{padding:10px 16px;border-top:1px solid var(--border);background:var(--surface)}
.w-in{height:44px;border:1px solid var(--control);border-radius:var(--radius-wbtn);padding:10px 14px;color:var(--muted);font-size:14px}
'''

# What makes each direction itself, beyond its tokens.
EXTRA = {
    'a': '',
    'b': '''
.badge{border-radius:3px;font-weight:600}
.badge.count{border-radius:3px}
.tabs{background:none;padding:0;gap:16px;border-bottom:1px solid var(--border);border-radius:0}
.tab{flex:none;padding:0 2px;height:36px;border:0;border-bottom:3px solid transparent;border-radius:0;font-weight:600}
.tab.on{background:none;border-bottom-color:var(--accent);color:var(--text)}
.tabs.mode{display:flex;align-self:stretch}
.list{background:var(--bg)}
.list.demo{border-radius:0}
.group-h{background:var(--bg);border-top:0;height:28px}
.group-h h3{font-family:var(--font-title);font-weight:700;font-size:13px}
.row{padding:0 14px 0 0;gap:12px}
.row .lead{width:76px;align-self:stretch;flex:none;display:flex;flex-direction:column;justify-content:center;padding-left:14px;gap:1px}
.row .lead .n{font-size:22px;line-height:24px;font-weight:600;letter-spacing:-0.04em;white-space:nowrap}
.row .lead .n small{font:500 12px/14px var(--font);letter-spacing:0;margin-left:3px}
.row .lead .u{font-size:12px;line-height:14px;font-weight:500}
.row .lead.warn{background:var(--warn-bg);color:var(--warn-fg)}
.row .lead.danger{background:var(--danger-bg);color:var(--danger-fg)}
.row .lead.quiet .n{font-size:13px;line-height:18px;font-weight:500;color:var(--muted);letter-spacing:0}
.row .name{font-weight:600}
.row.unread .name{font-weight:700}
.row .rb{gap:4px}
.row.sel{background:var(--surface);box-shadow:none}
.row.sel::before{width:4px}
.msg.agent{background:var(--accent-soft);border:0;margin-left:48px}
.msg.note{margin-left:48px}
.msg .mt,.facts .num,.time{font-family:var(--mono);font-size:12px}
.L-panes .ctabs{background:var(--surface)}
.ctab{border:0;border-radius:0;background:none;padding:0 4px;margin-right:12px;font-weight:600}
.ctab.on{background:none;color:var(--text)}
.ctab.on::after{left:0;right:0;border-radius:0}
.rail{background:var(--bg)}
.rail-item.on{background:var(--accent);color:var(--accent-text)}
.rail-item.on::before{display:none}
.face.on{border-color:var(--text)}
''',
    'c': '''
.badge{font-size:13px;line-height:18px;padding:3px 10px}
.badge.count{padding:2px 7px;min-width:24px}
.tabs{border-radius:9999px;padding:4px}
.tab{border-radius:9999px;height:36px}
.tab.on{box-shadow:0 1px 2px rgb(70 45 20 / .1)}
.list-head{padding:20px 20px 14px}
.group-h{height:36px;padding:0 20px;font-size:14px}.group-h h3{font-size:14px}
.row{padding:0 20px;gap:14px}
.row .name{font-weight:600}.row.unread .name{font-weight:700}
.row .l2{font-size:15px}
.row .av{background:var(--accent-soft);color:var(--accent-strong)}
.row.sel{box-shadow:none}
.row.sel::before{width:4px;border-radius:0 4px 4px 0;top:10px;bottom:10px}
.thread{gap:12px}
.msg{padding:10px 16px;max-width:84%;align-self:flex-start;border:1px solid var(--border);border-bottom-left-radius:6px}
.msg.agent{background:var(--accent-soft);border-color:transparent;margin-left:0;align-self:flex-end;border-bottom-left-radius:var(--radius-bubble);border-bottom-right-radius:6px}
.msg.note{margin-left:0;align-self:flex-end;border-style:dashed;border-bottom-left-radius:var(--radius-bubble);border-bottom-right-radius:6px}
.ta{border-radius:18px;padding:10px 16px}
.input{border-radius:9999px;padding:0 16px}
.composer{padding:14px 20px}
.ctab{border-radius:9999px;padding:0 14px}
.ctab.on::after{display:none}
.ctab.on{box-shadow:inset 0 0 0 1px var(--accent)}
.conv-head{padding:20px 24px 14px}
.rail-item{border-radius:9999px}
.link{border-radius:14px}
''',
    'd': '''
.badge{border-radius:4px;padding:1px 6px;font-size:12px;line-height:16px}
.badge.count{border-radius:9999px;min-width:18px;padding:1px 5px}
.tabs{padding:2px;gap:2px;border-radius:6px;background:var(--accent-soft)}
.tab{height:28px;font-size:13px;border-radius:4px;gap:4px;padding:0 6px}
.list-head{padding:12px 12px 8px;gap:8px}
.group-h{height:26px;padding:0 12px;font-size:12px}.group-h h3{font-size:12px}
.row{padding:0 12px;gap:8px}
.row .rb{gap:2px}
.row .l1{gap:6px}
.row .l2{font-size:13px;line-height:18px;gap:6px}
.row .time{font-weight:400}
.list{background:var(--bg)}
.list.demo{background:var(--bg)}
.L-panes .panel{background:var(--bg)}
.row.sel{background:var(--surface);box-shadow:none}
.group-h{background:var(--accent-soft)}
.btn{font-size:13px;padding:0 12px}.btn.sm{padding:0 10px}
.input{font-size:13px;padding:0 8px}
.thread{gap:6px;padding:10px 16px}
.msg{padding:6px 10px}
.msg.agent{margin-left:0}
.msg.note{margin-left:0;border-width:0 0 0 3px;border-style:solid;border-color:var(--warn-bg);border-radius:0 var(--radius-bubble) var(--radius-bubble) 0}
.msg .meta{font-size:12px;line-height:16px}
.notice{font-size:12px}
.composer{padding:8px 12px;gap:6px}
.ta{min-height:44px;padding:6px 10px}
.conv-head{padding:12px 16px 10px;gap:6px}
.facts{font-size:13px}.facts dt{font-size:12px}
.ctabs,.L-panes .ctabs{height:36px;padding:6px 12px 0}
.ctab{height:30px;font-size:13px;border-radius:6px 6px 0 0;border-bottom:0;padding:0 10px}
.ctab.on{background:var(--surface);color:var(--text);box-shadow:none;border-color:var(--border)}
.ctab.on::after{top:0;bottom:auto;left:0;right:0;height:2px;border-radius:0}
.L-panes .ctabs{background:var(--bg)}
.rail-item{width:40px;height:40px}
.kv,.link{font-size:13px}.kv dt{font-size:12px}
.link{border-color:var(--border)}
.pcard{gap:8px}
.rail-item.on{background:var(--accent-soft);color:var(--text)}
''',
}


def root_vars(d, scope=None):
    t, ty = d['t'], d['type']
    v = {
        '--bg': t['bg'], '--surface': t['surface'], '--surface2': t['surface2'], '--text': t['text'], '--muted': t['muted'],
        '--accent': t['accent'], '--accent-text': t['accent_text'], '--accent-soft': t['accent_soft'],
        '--accent-strong': t['accent_strong'], '--sel-border': t['sel_border'], '--border': t['border'],
        '--control': t['control'], '--success-fg': t['success_fg'], '--success-bg': t['success_bg'],
        '--warn-fg': t['warn_fg'], '--warn-bg': t['warn_bg'], '--danger-fg': t['danger_fg'], '--danger-bg': t['danger_bg'],
        '--destructive': t['destructive'], '--info-fg': t['info_fg'], '--info-bg': t['info_bg'],
        '--neutral-fg': t.get('neutral_fg', t['info_fg']), '--neutral-bg': t.get('neutral_bg', t['info_bg']),
        '--note-bg': t['note_bg'], '--note-border': t['note_border'], '--ring': t['ring'],
        '--radius': '%dpx' % d['radius'], '--radius-sm': '%dpx' % d['radius_sm'], '--radius-btn': '%dpx' % d['radius_btn'],
        '--radius-btn-in': '%dpx' % min(d['radius_btn'], d['radius'] + 4), '--radius-bubble': '%dpx' % d['radius_bubble'],
        '--radius-widget': '%dpx' % d['radius_widget'], '--radius-wbubble': '%dpx' % d['radius_wbubble'],
        '--radius-wbtn': '%dpx' % (9999 if d['radius_btn'] > 100 else d['radius_wbubble']),
        '--shadow': d['shadow'], '--row-h': '%dpx' % d['row_h'], '--control-h': '%dpx' % d['control_h'],
        '--control-sm': '%dpx' % max(28, d['control_h'] - 4), '--card-pad': '%dpx' % d['card_pad'], '--gap': '%dpx' % d['gap'],
        '--rail-w': '%dpx' % d['rail_w'], '--list-w': '%dpx' % d['list_w'], '--panel-w': '%dpx' % d['panel_w'],
        '--font': d['font'], '--font-title': d['font_title'], '--mono': d['font_mono'], '--track': d['title_track'],
        '--fs-h1c': '%dpx' % max(16, ty['title'][0] - 4),
        '--w-bg': t['surface'] if d['key'] in ('b', 'd') else t['bg'],
        '--w-agent': t['surface2'] if d['key'] in ('b', 'd') else t['surface'],
        '--w-agent-border': '0' if d['key'] in ('b', 'd') else '1px solid ' + t['border'],
    }
    for k in ('title', 'section', 'body', 'small', 'code'):
        size, line, weight = ty[k]
        v['--fs-' + k], v['--lh-' + k], v['--w-' + k] = '%dpx' % size, '%gpx' % line, str(weight)
    return (scope or ':root') + '{' + ';'.join('%s:%s' % kv for kv in v.items()) + '}'


def board(d):
    ty = d['type']
    cells = [
        (24, 24, 1552, 60, 'hd', '<h1 class="d t-title" style="font-size:32px;line-height:38px">%s</h1><p class="idea">%s</p>'
         '<div class="facts-b"><span>Inbox row</span><b>%d px high</b><span>Body text</span><b>%d px</b>'
         '<span>Corners</span><b>%d px</b><span>Fonts to ship</span><b>%s</b></div>'
         % (E(d['name']), E(d['idea']), d['row_h'], ty['body'][0], d['radius'], E(d['ship']))),
        (24, 100, 400, 576, '', part_palette(d)),
        (440, 100, 280, 318, '', part_type(d)),
        (440, 430, 280, 246, '', part_shape(d)),
        (736, 100, 396, 576, '', part_rows(d)),
        (1148, 100, 428, 576, '', part_msgs(d)),
        (24, 692, 1161, 484, '', '<div class="lab">6 Shared inbox with an open chat: the first 1161 × 462 px of the 1280 px screen (crop, real scale)</div>'
         '<div class="crop d">%s</div>' % app(d)),
        (1201, 692, 375, 484, '', part_widget(d)),
    ]
    body = ''.join('<section class="cell %s" style="left:%dpx;top:%dpx;width:%dpx;height:%dpx">%s</section>'
                   % (c, x, y, w, h, inner) for x, y, w, h, c, inner in cells)
    link = '<link rel="stylesheet" href="%s">' % d['fonts_link'] if d['fonts_link'] else ''
    css = (BOARD_CSS + DIR_CSS + EXTRA[d['key']]).replace('__SYS__', SYSTEM_SANS).replace('__MONO__', 'ui-monospace, Menlo, Consolas, monospace')
    return '''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Mood board %s (ARCH-04a)</title>
<!--
  THROWAWAY MOOD BOARD for ARCH-04a (issue #214). Not code to copy, and not the design system:
  docs/design/DESIGN.md and theme.css are unchanged. Generated by build_boards.py; edit that, not this.
  Rendered to board.png at 1600 x 1200 by render.sh. People are synthetic (@example.com).
  %s
-->
%s
<style>%s
%s</style>
</head>
<body class="dir-%s">
%s
</body>
</html>
''' % (E(d['name']),
       'Fonts for this mock-up load from fonts.bunny.net; offline it falls back to the system font.' if link else 'No web font is loaded.',
       link, root_vars(d), css, d['key'], body)


def scoped(css, prefix):
    """Prefix every selector in a flat stylesheet, so four directions can share one page."""
    out = []
    for rule in css.split('}'):
        if '{' not in rule:
            continue
        sel, body = rule.split('{', 1)
        out.append(','.join('%s %s' % (prefix, x.strip()) for x in sel.split(',')) + '{' + body + '}')
    return '\n'.join(out)


def compare():
    cols, css, links, x = [], [], [], 16
    for d in DIRECTIONS:
        pre = '.dir-' + d['key']
        css.append(root_vars(d, pre))
        css.append(scoped(EXTRA[d['key']], pre))
        if d['fonts_link']:
            links.append('<link rel="stylesheet" href="%s">' % d['fonts_link'])
        pad = min(d['gap'], 12)
        cols.append('<section class="cell" style="left:%dpx;top:24px;width:%dpx;height:852px"><div class="lab">%s · rows %d px · list %d px wide</div>'
                    '<div class="cmp d dir-%s L-%s" style="padding:%dpx %dpx 0">%s</div></section>'
                    % (x, d['list_w'] + 2 * pad, E(d['name']), d['row_h'], d['list_w'], d['key'], d['layout'], pad, pad,
                       inbox_list(d, ROWS + MORE)))
        x += d['list_w'] + 2 * pad + 16
    page_css = (BOARD_CSS + DIR_CSS).replace('__SYS__', SYSTEM_SANS).replace('__MONO__', 'ui-monospace, Menlo, Consolas, monospace')
    return '''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Mood board comparison: the same inbox list in four directions (ARCH-04a)</title>
<!--
  THROWAWAY MOOD BOARD for ARCH-04a (issue #214). Not code to copy. Generated by build_boards.py.
  The same inbox list, real scale, 830 px of height in each direction: count the rows.
  Fonts for this mock-up load from fonts.bunny.net; offline it falls back to the system font.
-->
%s
<style>%s
body{height:900px}
.cmp{height:830px;overflow:hidden;background:var(--bg);outline:1px solid #c9c9c9;outline-offset:-1px}
.cmp .list{height:100%%}
.cmp.L-cards .list{border-bottom:0;border-bottom-left-radius:0;border-bottom-right-radius:0}
%s</style>
</head>
<body>
%s
</body>
</html>
''' % (''.join(links), page_css, '\n'.join(css), ''.join(cols))


if __name__ == '__main__':
    os.makedirs(os.path.join(HERE, 'compare'), exist_ok=True)
    with open(os.path.join(HERE, 'compare', 'board.html'), 'w') as f:
        f.write(compare())
    print('wrote compare/board.html')
    for d in DIRECTIONS:
        folder = os.path.join(HERE, d['folder'])
        os.makedirs(folder, exist_ok=True)
        with open(os.path.join(folder, 'board.html'), 'w') as f:
            f.write(board(d))
        print('wrote', d['folder'] + '/board.html')
