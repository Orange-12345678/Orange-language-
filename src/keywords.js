// Every reserved word in Orange lives here. To rename a keyword, change the word on the left.
// word in your source code -> token name used inside the language
export const KEYWORDS = {
  // showing things
  Write: 'WRITE',       // Write("hi") prints; Write.1("hi") saves a message to show later
  show: 'SHOW',         // show:Write.1 prints the saved message
  warn: 'WARN',         // warn("careful") prints a yellow warning

  // structure
  function: 'FUNCTION', // function name(a, b) ... end
  return: 'RETURN',     // give a value back
  repeat: 'REPEAT',     // repeat(3) or repeat(x < 10) ... end
  each: 'EACH',         // each item in list ... end
  in: 'IN',             // used by each
  stop: 'STOP',         // leave a repeat/each now
  skip: 'SKIP',         // jump to the next turn of a repeat/each
  end: 'END',           // closes a function / repeat / each / claim / item

  // deciding
  claim: 'CLAIM',       // the "if"
  reason: 'REASON',     // another check (reason test) or the fallback (reason else)
  else: 'ELSE',         // only used right after reason
  and: 'AND',
  or: 'OR',
  not: 'NOT',
  true: 'TRUE',         // correct
  false: 'FALSE',       // wrong
  nil: 'NIL',           // no value

  // data
  List: 'LIST',         // List;(1, 2, 3)
  item: 'ITEM',         // item Crate ... end
  colors: 'COLORS',     // properties for items
  material: 'MATERIAL',
  texture: 'TEXTURE',

  // setup and built-in services
  important: 'IMPORTANT',           // important;( ... ) runs first, wherever it is written
  math: 'MATH',                     // math.random() and friends
  textservice: 'TEXTSERVICE',       // text tools + stores information
  networkservice: 'NETWORKSERVICE', // stores network information
  userservice: 'USERSERVICE',       // stores information about the user

  // games
  Wait: 'WAIT',         // Wait(1) pauses for 1 second
  forever: 'FOREVER',   // runs its lines again and again, once per frame, until stop
  canvas: 'CANVAS',     // canvas(400, 300) makes the drawing area
  Draw: 'DRAW',         // Draw.rect(...), Draw.circle(...), Draw.text(...), Draw.item(...)
  key: 'KEY',           // key.down("left"), key.pressed("space")
  mouse: 'MOUSE',       // mouse.x, mouse.y, mouse.down, mouse.clicked
  touching: 'TOUCHING', // touching(a, b) is true when two items overlap
  sound: 'SOUND',       // sound.beep(440, 0.2), sound.play("coin")
  score: 'SCORE',       // score.add(10), score.value

  // websites
  page: 'PAGE',         // page("My site") starts a web page
  heading: 'HEADING',   // heading("Hello")
  text: 'TEXT',         // text("a paragraph")
  button: 'BUTTON',     // button("Click me")
  link: 'LINK',         // link("Orange", "https://...")
  image: 'IMAGE',       // image(source, "description")
  style: 'STYLE',       // style(thing, "color", "orange")
  when: 'WHEN',         // when myButton ... end runs when it is clicked
  enter: 'ENTER',       // enter bar ... end runs when Enter is pressed in a typing box (input)
  loaded: 'LOADED',     // loaded view ... end runs when a web view has finished loading
};
