// The Toolbox: ready-made things to drop into a project, made by the Orange team.
// "My items" (things you save yourself) are kept in your settings.
// Builds are groups of shapes; scripts come with their kind (Script, DataScript, ServiceScript, ObjectScript).
const P = (type, name, position, scale, color, rotation = [0, 0, 0]) => ({ type, name, position, scale, color, rotation });

export const TOOLBOX = [
  // ---- builds
  { id: 'tree', kind: 'build', name: 'Tree', by: 'Orange team', note: 'A trunk and leafy top',
    parts: [P('cylinder', 'Trunk', [0, 0.75, 0], [0.4, 1.5, 0.4], '#8b5a2b'), P('sphere', 'Leaves', [0, 2.1, 0], [1.8, 1.8, 1.8], '#2fb36b')] },
  { id: 'house', kind: 'build', name: 'House', by: 'Orange team', note: 'Walls and a pointy roof',
    parts: [P('cube', 'Walls', [0, 1, 0], [2.4, 2, 2.4], '#f5e6c8'), P('cone', 'Roof', [0, 2.6, 0], [3.2, 1.2, 3.2], '#b4442c'), P('cube', 'Door', [0, 0.6, 1.21], [0.6, 1.2, 0.05], '#6b3e1f')] },
  { id: 'snowman', kind: 'build', name: 'Snowman', by: 'Orange team', note: 'Three snowballs and a carrot nose',
    parts: [P('sphere', 'Bottom', [0, 0.6, 0], [1.2, 1.2, 1.2], '#ffffff'), P('sphere', 'Middle', [0, 1.45, 0], [0.9, 0.9, 0.9], '#ffffff'), P('sphere', 'Head', [0, 2.1, 0], [0.6, 0.6, 0.6], '#ffffff'), P('cone', 'Nose', [0, 2.1, 0.38], [0.12, 0.35, 0.12], '#f26a1b', [90, 0, 0])] },
  { id: 'car', kind: 'build', name: 'Car', by: 'Orange team', note: 'A body and four wheels',
    parts: [P('cube', 'Body', [0, 0.6, 0], [2.4, 0.6, 1.2], '#3b82f6'), P('cube', 'Top', [-0.2, 1.1, 0], [1.2, 0.5, 1.1], '#93c5fd'),
      P('cylinder', 'Wheel 1', [0.8, 0.3, 0.6], [0.6, 0.2, 0.6], '#111111', [90, 0, 0]), P('cylinder', 'Wheel 2', [-0.8, 0.3, 0.6], [0.6, 0.2, 0.6], '#111111', [90, 0, 0]),
      P('cylinder', 'Wheel 3', [0.8, 0.3, -0.6], [0.6, 0.2, 0.6], '#111111', [90, 0, 0]), P('cylinder', 'Wheel 4', [-0.8, 0.3, -0.6], [0.6, 0.2, 0.6], '#111111', [90, 0, 0])] },
  { id: 'rocket', kind: 'build', name: 'Rocket', by: 'Orange team', note: 'Ready for space',
    parts: [P('cylinder', 'Rocket body', [0, 1.5, 0], [0.8, 2.2, 0.8], '#e5e7eb'), P('cone', 'Rocket tip', [0, 3.05, 0], [0.8, 0.9, 0.8], '#e5484d'), P('cone', 'Flame', [0, 0.2, 0], [0.5, 0.6, 0.5], '#f9c74f', [180, 0, 0])] },
  { id: 'ground', kind: 'build', name: 'Grass ground', by: 'Orange team', note: 'A big green floor',
    parts: [P('plane', 'Ground', [0, 0, 0], [30, 1, 30], '#3f9d4f')] },
  { id: 'stairs', kind: 'build', name: 'Stairs', by: 'Orange team', note: 'Five steps up',
    parts: [0, 1, 2, 3, 4].map((i) => P('cube', 'Step ' + (i + 1), [0, 0.2 + i * 0.4, -i * 0.6], [2, 0.4, 0.6], '#9aa3ad')) },
  // ---- scripts
  { id: 'mover', kind: 'script', type: 'object', lang: 'orange', name: 'Arrow keys mover', by: 'Orange team', note: 'ObjectScript: move its object with the arrow keys',
    code: '// ObjectScript: the arrow keys move this object\nspeed = 0.1\nforever\n  claim key.down("left")\n    me.x = me.x - speed\n  end\n  claim key.down("right")\n    me.x = me.x + speed\n  end\n  claim key.down("up")\n    me.z = me.z - speed\n  end\n  claim key.down("down")\n    me.z = me.z + speed\n  end\nend\n' },
  { id: 'spinner', kind: 'script', type: 'object', lang: 'orange', name: 'Spinner', by: 'Orange team', note: 'ObjectScript: keeps its object turning',
    code: '// ObjectScript: turns this object around and around\nforever\n  me.turn = me.turn + 2\nend\n' },
  { id: 'bouncer', kind: 'script', type: 'object', lang: 'orange', name: 'Bouncer', by: 'Orange team', note: 'ObjectScript: hops up and down',
    code: '// ObjectScript: hops up and down\nstart = me.y\nspeed = 0.08\nforever\n  me.y = me.y + speed\n  claim me.y > start + 1.5 or me.y < start\n    speed = 0 - speed\n  end\nend\n' },
  { id: 'jumper', kind: 'script', type: 'object', lang: 'orange', name: 'Jump with space', by: 'Orange team', note: 'ObjectScript: turn on Gravity, then press space to jump',
    code: '// ObjectScript: press space to jump (turn on Gravity and turn off Anchored in the Inspector)\nforever\n  claim key.pressed("space")\n    me.y = me.y + 1.5\n  end\nend\n' },
  { id: 'game-data', kind: 'script', type: 'data', lang: 'orange', name: 'Score and lives', by: 'Orange team', note: 'DataScript: values every script can use',
    code: '// DataScript: values every script can use\nlives = 3\npoints = 0\nlevel_names = List;("Forest", "Cave", "Castle")\n' },
  { id: 'timer', kind: 'script', type: 'service', lang: 'orange', name: 'Timer', by: 'Orange team', note: 'ServiceScript: counts the seconds',
    code: '// ServiceScript: counts the seconds while your creation plays\nseconds = 0\nforever\n  Wait(1)\n  seconds = seconds + 1\n  Write("Time:", seconds)\nend\n' },
  { id: 'camera-follow', kind: 'script', type: 'service', lang: 'orange', name: 'Camera follows', by: 'Orange team', note: 'ServiceScript: the camera follows an object called Player',
    code: '// ServiceScript: the camera follows the object called Player\ncam = find("Camera")\nplayer = find("Player")\nforever\n  cam.x = player.x\n  cam.y = player.y + 3\n  cam.z = player.z + 8\nend\n' },
  { id: 'page', kind: 'script', type: 'script', lang: 'orange', name: 'Click counter page', by: 'Orange team', note: 'Script: a web page with a button',
    code: 'page("Click counter")\nheading("Click the button!")\nclicks = 0\nb = button("Click me")\nt = text("0 clicks")\nwhen b\n  clicks = clicks + 1\n  t.text = clicks + " clicks"\nend\n' },
  { id: 'browser-start', kind: 'script', type: 'script', lang: 'orange', name: 'Mini browser (WebScript starter)', by: 'Orange team', note: 'Script: a search bar, your own search index and a web view',
    code: "// WebScript starter: a tiny browser with a search bar, your own search index and a web view\npage(\"My browser\")\nstyle(page(\"My browser\"), \"background\", \"white\")\n\nindex.add(\"Orange language\", \"https://orange-12345678.github.io/Orange-language-/\", \"orange coding language beginner\")\nindex.add(\"Example\", \"https://example.org\", \"example website demo\")\n\nbar = input(\"Search or type a web address...\")\ngo = button(\"Go\")\nback = button(\"Back\")\ntop = row(back, bar, go)\nstyle(top, \"gap\", 8)\nstyle(top, \"glass\", \"on\")\nstyle(top, \"shadow\", \"soft\")\n\nview = web(\"https://example.org\")\nresults = text(\"\")\nbox1 = column(top, results, view)\nstyle(box1, \"gap\", 10)\n\nfunction open_it(q)\n  claim textservice.contains(q, \"://\")\n    view.go(q)\n  reason else\n    found = index.find(q)\n    claim found.length() > 0\n      view.go(found[0].url)\n      results.text = found.length() + \" results, showing \" + found[0].title\n    reason else\n      results.text = \"Nothing found for \" + q\n    end\n  end\nend\n\nenter bar\n  open_it(bar.text)\nend\nwhen go\n  open_it(bar.text)\nend\nwhen back\n  view.back()\nend\nloaded view\n  save(\"last\", view.url)\nend\n" },
  { id: 'py-data', kind: 'script', type: 'data', lang: 'plus', name: 'Player stats (Orange+)', by: 'Orange team', note: 'DataScript in Orange+: a Python dictionary',
    code: '# DataScript: values every script can use\nstats = {"health": 100, "speed": 2, "name": "Hero"}\n' },
  { id: 'py-spin', kind: 'script', type: 'object', lang: 'plus', name: 'Spinner (Orange+)', by: 'Orange team', note: 'ObjectScript in Orange+',
    code: '# ObjectScript: turns this object around and around\nforever\n    me.turn += 2\nend\n' },
];

// a new script of each kind starts with its shape and keywords
export const SCRIPT_KINDS = {
  script: { label: 'Script', icon: 'code', note: 'Runs when you press Play (the one you have open).' },
  data: { label: 'DataScript', icon: 'data', note: 'Holds values (numbers, text, lists) that every other script can use. It runs first.' },
  service: { label: 'ServiceScript', icon: 'gear', note: 'Runs the whole time, alongside your other scripts: timers, music, cameras.' },
  object: { label: 'ObjectScript', icon: 'cube', note: 'Belongs to one object in your scene. Inside it, me is that object.' },
};
export function starter(kind, lang, object) {
  const c = lang === 'plus' ? '#' : '//', ind = lang === 'plus' ? '    ' : '  ';
  if (kind === 'data') return `${c} DataScript: values every script can use\n${lang === 'plus' ? 'settings = {"speed": 1}' : 'speed = 1'}\n`;
  if (kind === 'service') return `${c} ServiceScript: runs the whole time, alongside your other scripts\nforever\n${ind}\nend\n`;
  if (kind === 'object') return `${c} ObjectScript for ${object || 'an object'}: me is that object\nforever\n${ind}me.turn = me.turn + 1\nend\n`;
  return '';
}
