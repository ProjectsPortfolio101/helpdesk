"""The four visual directions for the ARCH-04a mood board. Throwaway design tooling.

Direction A copies docs/design/DESIGN.md v0.1 (8 Dec 2026) hex for hex. B, C and D are proposals
for Mohsin to choose from; nothing here changes DESIGN.md or theme.css.
"""

SYSTEM_SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", Helvetica, Arial, sans-serif'
SYSTEM_MONO = 'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace'

# One tenant colour on all four widgets, so they compare like for like. It is not any direction's accent.
TENANT = '#C2410C'
TENANT_NAME = 'Example Shop'
# Other tenant colours tried on the widget header. #1F6FEB and #FFFF00 are the PRD's own examples (CHT-01).
TENANT_ALSO = ['#1F6FEB', '#7C3AED', '#0F766E', '#111827', '#FFFF00']

DIRECTIONS = [
    {
        'key': 'a', 'folder': 'a-calm-refined', 'name': 'A. Calm, refined',
        'idea': 'The 8 December taste at its best: white cards on cool grey, one emerald for actions and '
                'focus, and nothing on screen louder than the customer’s message.',
        'fonts_link': 'https://fonts.bunny.net/css?family=inter:400,500,600',
        'font': 'Inter, ' + SYSTEM_SANS, 'font_title': 'Inter, ' + SYSTEM_SANS, 'font_mono': SYSTEM_MONO,
        'family_name': 'Inter', 'mono_name': 'system monospace',
        'dependency': 'Not a system font. In DESIGN.md since 8 Dec, but no font file is in the repository yet: 3 files, about 72 KB.',
        'ship': 'Inter, 3 files, 72 KB',
        'type': {  # size, line height, weight
            'title': (24, 30, 600), 'section': (18, 25, 600), 'body': (15, 22.5, 400),
            'small': (13, 18, 400), 'code': (13, 18, 400)},
        'title_track': '0',
        't': {
            'bg': '#F1F5F9', 'surface': '#FFFFFF', 'surface2': '#F8FAFC', 'text': '#0F172A', 'muted': '#475569',
            'accent': '#047857', 'accent_text': '#FFFFFF', 'accent_soft': '#ECFDF5', 'accent_strong': '#065F46',
            'sel_border': '#A7F3D0', 'border': '#E2E8F0', 'control': '#7F8DA3',
            'success_fg': '#065F46', 'success_bg': '#ECFDF5', 'warn_fg': '#92400E', 'warn_bg': '#FEF3C7',
            'danger_fg': '#991B1B', 'danger_bg': '#FEE2E2', 'destructive': '#B91C1C',
            'info_fg': '#334155', 'info_bg': '#F1F5F9', 'note_bg': '#FFFBEB', 'note_border': '#FDE68A',
            'ring': '#047857'},
        'radius': 8, 'radius_sm': 6, 'radius_btn': 8, 'radius_bubble': 8, 'radius_widget': 16, 'radius_wbubble': 12,
        'shadow': 'none', 'shadow_text': 'none on cards',
        'row_h': 76, 'control_h': 40, 'card_pad': 20, 'gap': 16,
        'spacing': [4, 8, 12, 16, 20, 24, 32],
        'rail_w': 72, 'list_w': 380, 'panel_w': 300, 'layout': 'cards', 'row_style': 'plain',
        'borrows': [
            ('Zendesk Garden', 'Grey for everything that is not interactive; red, green and yellow only for '
             'status, never colour alone.', 'garden.zendesk.com/design/color, 10 Dec 2026, confirmed on the page'),
            ('shadcn/ui', 'Colours named in surface and text pairs and one radius value, so the theme is one '
             'file.', 'ui.shadcn.com/docs/theming, 10 Dec 2026, confirmed on the page'),
            ('Shopify Polaris', 'White cards on a grey page, one job per card.',
             '10 Dec 2026: the colour page now redirects and no longer says this; from memory'),
        ],
    },
    {
        'key': 'b', 'folder': 'b-distinctive', 'name': 'B. Distinctive: the clock',
        'idea': 'Chat is about time, so time is the one loud thing: every row leads with how long someone has '
                'waited, in station-board numerals; a grotesque with character and one ultramarine do the rest.',
        'fonts_link': 'https://fonts.bunny.net/css?family=bricolage-grotesque:400,500,600,700|jetbrains-mono:400,500,600',
        'font': '"Bricolage Grotesque", ' + SYSTEM_SANS, 'font_title': '"Bricolage Grotesque", ' + SYSTEM_SANS,
        'font_mono': '"JetBrains Mono", ' + SYSTEM_MONO,
        'family_name': 'Bricolage Grotesque', 'mono_name': 'JetBrains Mono',
        'dependency': 'Not system fonts: two new dependencies, 6 files, about 133 KB. Both open source (SIL Open Font License).',
        'ship': '2 families, 6 files, 133 KB',
        'type': {
            'title': (28, 32, 700), 'section': (18, 24, 600), 'body': (15, 22.5, 400),
            'small': (13, 18, 500), 'code': (13, 18, 500)},
        'title_track': '-0.02em',
        't': {
            'bg': '#F3F3F3', 'surface': '#FFFFFF', 'surface2': '#F3F3F3', 'text': '#111111', 'muted': '#555555',
            'accent': '#2230D8', 'accent_text': '#FFFFFF', 'accent_soft': '#E6E8FF', 'accent_strong': '#1A2599',
            'sel_border': '#2230D8', 'border': '#DCDCDC', 'control': '#7A7A7A',
            'success_fg': '#0B6B3A', 'success_bg': '#DDF5E6', 'warn_fg': '#6F4200', 'warn_bg': '#FFE08A',
            'danger_fg': '#A1140E', 'danger_bg': '#FFD9D4', 'destructive': '#B3170F',
            'info_fg': '#1A2599', 'info_bg': '#E6E8FF', 'neutral_fg': '#333333', 'neutral_bg': '#E4E4E4', 'note_bg': '#FFF7D1', 'note_border': '#E5C75A',
            'ring': '#2230D8'},
        'radius': 4, 'radius_sm': 3, 'radius_btn': 4, 'radius_bubble': 4, 'radius_widget': 8, 'radius_wbubble': 6,
        'shadow': 'none', 'shadow_text': 'none; panes meet edge to edge',
        'row_h': 64, 'control_h': 40, 'card_pad': 16, 'gap': 0,
        'spacing': [4, 8, 12, 16, 24, 32, 48],
        'rail_w': 64, 'list_w': 392, 'panel_w': 300, 'layout': 'panes', 'row_style': 'clock',
        'borrows': [
            ('Flighty', 'Time written as the thing you read first: "Delayed 45m", "6:30pm (45m late)".',
             'flighty.com, 10 Dec 2026, confirmed on the page'),
            ('IBM Carbon', 'An expressive type set for the few big moments, a productive one for dense work, '
             'and a monospace beside them for figures.',
             'carbondesignsystem.com/elements/typography, updated 29 Sep 2026, read 10 Dec 2026, confirmed'),
            ('Slack', 'Toned list pane, white reading pane, no cards between them.',
             'not opened on 10 Dec 2026 (desktop app); from memory'),
        ],
    },
    {
        'key': 'c', 'folder': 'c-warm-human', 'name': 'C. Warm and human',
        'idea': 'A person behind a shop counter: oat-paper tones, round shapes, faces before facts, and a '
                'typeface drawn so that no letter is mistaken for another.',
        'fonts_link': 'https://fonts.bunny.net/css?family=atkinson-hyperlegible-next:400,500,600,700',
        'font': '"Atkinson Hyperlegible Next", ' + SYSTEM_SANS,
        'font_title': '"Atkinson Hyperlegible Next", ' + SYSTEM_SANS, 'font_mono': SYSTEM_MONO,
        'family_name': 'Atkinson Hyperlegible Next', 'mono_name': 'system monospace',
        'dependency': 'Not a system font: a new dependency, 4 files, about 50 KB. Free for commercial use; the licence needs a read.',
        'ship': '1 family, 4 files, 50 KB',
        'type': {
            'title': (26, 32, 700), 'section': (19, 26, 600), 'body': (16, 25, 400),
            'small': (14, 20, 400), 'code': (14, 20, 400)},
        'title_track': '-0.01em',
        't': {
            'bg': '#F4EFE7', 'surface': '#FFFDF9', 'surface2': '#FAF5EE', 'text': '#2A2320', 'muted': '#5F554C',
            'accent': '#7B2D5F', 'accent_text': '#FFFFFF', 'accent_soft': '#F5E8F0', 'accent_strong': '#5E1F48',
            'sel_border': '#DDB8CF', 'border': '#E5DCCF', 'control': '#8B7E70',
            'success_fg': '#2A6A3C', 'success_bg': '#E2F1DF', 'warn_fg': '#7A4500', 'warn_bg': '#FBE6AE',
            'danger_fg': '#9E1C1C', 'danger_bg': '#FADAD3', 'destructive': '#A82020',
            'info_fg': '#4A4038', 'info_bg': '#ECE4D8', 'note_bg': '#FFF4CC', 'note_border': '#E8CC80',
            'ring': '#7B2D5F'},
        'radius': 14, 'radius_sm': 10, 'radius_btn': 9999, 'radius_bubble': 18, 'radius_widget': 20, 'radius_wbubble': 18,
        'shadow': '0 1px 2px rgb(70 45 20 / .06), 0 6px 16px rgb(70 45 20 / .07)',
        'shadow_text': 'soft, warm, on every card',
        'row_h': 84, 'control_h': 44, 'card_pad': 24, 'gap': 16,
        'spacing': [4, 8, 12, 16, 24, 32, 40],
        'rail_w': 72, 'list_w': 380, 'panel_w': 300, 'layout': 'cards', 'row_style': 'avatar',
        'borrows': [
            ('Atkinson Hyperlegible', 'Letterforms made to be told apart: open counters, distinct pairs, clear '
             'uprights.', 'brailleinstitute.org/freefont, 10 Dec 2026, confirmed on the page'),
            ('Help Scout', '"Support software should treat customers like people, not tickets": the face and '
             'name lead each row.', 'helpscout.com, 10 Dec 2026, quote confirmed on the page'),
            ('Mailchimp', 'Warm black text on warm off-white in place of grey on white.',
             'ux.mailchimp.com/patterns/color returned an error on 10 Dec 2026; from memory'),
        ],
    },
    {
        'key': 'd', 'folder': 'd-signal', 'name': 'D. Signal',
        'idea': 'The product has no colour of its own: ink on neutral grey in the font each computer already '
                'has, so the only colour an agent sees is a customer waiting, a promise broken, or the '
                'tenant’s own brand.',
        'fonts_link': '',
        'font': SYSTEM_SANS, 'font_title': SYSTEM_SANS, 'font_mono': SYSTEM_MONO,
        'family_name': 'System font', 'mono_name': 'system monospace',
        'dependency': 'No dependency, nothing to download. San Francisco on a Mac (shown), Segoe UI on Windows, Roboto on Android.',
        'ship': 'none',
        'type': {
            'title': (20, 26, 600), 'section': (15, 20, 600), 'body': (14, 20, 400),
            'small': (13, 18, 400), 'code': (13, 18, 400)},
        'title_track': '-0.01em',
        't': {
            'bg': '#F5F5F5', 'surface': '#FFFFFF', 'surface2': '#FAFAFA', 'text': '#171717', 'muted': '#525252',
            'accent': '#171717', 'accent_text': '#FFFFFF', 'accent_soft': '#EBEBEB', 'accent_strong': '#171717',
            'sel_border': '#171717', 'border': '#E0E0E0', 'control': '#858585',
            'success_fg': '#14532D', 'success_bg': '#DCFCE7', 'warn_fg': '#5C3A00', 'warn_bg': '#FCD34D',
            'danger_fg': '#FFFFFF', 'danger_bg': '#B42318', 'destructive': '#B42318',
            'info_fg': '#404040', 'info_bg': '#EBEBEB', 'note_bg': '#FFFBEB', 'note_border': '#EBCB55',
            'ring': '#171717'},
        'radius': 6, 'radius_sm': 4, 'radius_btn': 6, 'radius_bubble': 6, 'radius_widget': 12, 'radius_wbubble': 10,
        'shadow': 'none', 'shadow_text': 'none; 1 px lines only',
        'row_h': 56, 'control_h': 32, 'card_pad': 16, 'gap': 0,
        'spacing': [2, 4, 8, 12, 16, 24, 32],
        'rail_w': 56, 'list_w': 320, 'panel_w': 280, 'layout': 'panes', 'row_style': 'compact',
        'borrows': [
            ('Vercel Geist', 'Grey is the default for text, icons, fills, borders and dividers; each step of '
             'the scale has one job.', 'vercel.com/geist/colors, 10 Dec 2026, confirmed on the page'),
            ('GitHub Primer', 'The system font stack and a 14 px base size for dense work.',
             'github.com/primer/css typography variables, 10 Dec 2026, confirmed in the file'),
            ('GOV.UK Design System', 'One colour, one job: "Only use this colour to indicate which element is '
             'focused on."', 'design-system.service.gov.uk/styles/colour, 10 Dec 2026, confirmed on the page'),
        ],
    },
]


def pairs(d):
    """(label, foreground, background, ratio needed). 4.5 for text, 3.0 for non-text (WCAG 1.4.3, 1.4.11)."""
    t = d['t']
    return [
        ('Text on background', t['text'], t['bg'], 4.5),
        ('Text on surface', t['text'], t['surface'], 4.5),
        ('Muted text on background', t['muted'], t['bg'], 4.5),
        ('Muted text on surface', t['muted'], t['surface'], 4.5),
        ('Accent on surface', t['accent'], t['surface'], 4.5),
        ('Accent on background', t['accent'], t['bg'], 4.5),
        ('Accent text on accent', t['accent_text'], t['accent'], 4.5),
        ('Selected label on its tint', t['accent_strong'], t['accent_soft'], 4.5),
        ('Success on its fill', t['success_fg'], t['success_bg'], 4.5),
        ('Warning on its fill', t['warn_fg'], t['warn_bg'], 4.5),
        ('Danger on its fill', t['danger_fg'], t['danger_bg'], 4.5),
        ('Info on its fill', t['info_fg'], t['info_bg'], 4.5),
        ('White on destructive', '#FFFFFF', t['destructive'], 4.5),
        ('Text on internal note', t['text'], t['note_bg'], 4.5),
        ('Field border on surface', t['control'], t['surface'], 3.0),
        ('Focus ring on backgr.', t['ring'], t['bg'], 3.0),
    ]


def statuses(d):
    t = d['t']
    return {
        'success': (t['success_fg'], t['success_bg']),
        'warning': (t['warn_fg'], t['warn_bg']),
        'danger': (t['danger_fg'], t['danger_bg']),
        'info': (t['info_fg'], t['info_bg']),
    }


def extra_pairs(d):
    """Pairs that appear on the screens but have no chip on the board; printed by colour.py."""
    t = d['t']
    return [
        ('Muted text on selected tint', t['muted'], t['accent_soft'], 4.5),
        ('Muted text on second surface', t['muted'], t['surface2'], 4.5),
        ('Text on second surface', t['text'], t['surface2'], 4.5),
        ('Note label on note fill', t['warn_fg'], t['note_bg'], 4.5),
        ('Neutral badge', t.get('neutral_fg', t['info_fg']), t.get('neutral_bg', t['info_bg']), 4.5),
        ('Selected bar on surface', t['accent'], t['surface'], 3.0),
        ('Selected tab border on its track', t['control'], t['bg'] if d['key'] != 'd' else t['accent_soft'], 3.0),
        ('Field border on background', t['control'], t['bg'], 3.0),
    ]
