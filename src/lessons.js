// The "Learn" lessons shown in the playground. Each `code` is a small program that really runs.
export const LESSONS = [
  {
    title: '1. Say something',
    text: 'Write shows a message in the output. Text goes inside quotes. You can show several things at once by separating them with commas.',
    code: 'Write("Hello, Orange!")\nWrite("2 + 3 is", 2 + 3)',
  },
  {
    title: '2. Remember things',
    text: 'A name, an equals sign, and a value makes a variable: a box with a name that remembers something. The value can be anything: a number (12), text ("Sam the bot"), or true / false. One word of text can even skip the quotes: bot_name = bob. Use quotes when the text has spaces. Change a variable any time, and use + to join text.',
    code: 'bot_name = bob\ngreeting = "Hello there"\nage = 12\nready = true\nWrite(greeting + ", I am " + bot_name)\nage = age + 1\nWrite(bot_name, "is now", age, ready)',
  },
  {
    title: '3. Make decisions',
    text: 'claim checks something. If it is true, the lines inside run. reason checks another thing, and reason else is what happens when nothing matched. One end closes the whole group.',
    code: 'points = 85\nclaim points > 90\n  Write("Amazing!")\nreason points > 70\n  Write("Good job")\nreason else\n  Write("Keep trying")\nend',
  },
  {
    title: '4. Repeat things',
    text: 'repeat(3) runs the lines inside 3 times. repeat with a test, like repeat(n < 5), keeps going while the test is true. stop leaves early, skip jumps to the next turn.',
    code: 'repeat(3)\n  Write("hip hip hooray")\nend\n\nn = 0\nrepeat(n < 3)\n  n = n + 1\n  Write("n is", n)\nend',
  },
  {
    title: '5. Lists',
    text: 'A list holds many values: List;(a, b, c). The first spot is 0, not 1. each goes through every value.',
    code: 'fruits = List;("apple", "pear")\nfruits.add("plum")\nWrite(fruits[0], fruits.length())\neach f in fruits\n  Write("I like", f)\nend',
  },
  {
    title: '6. Your own functions',
    text: 'A function is a command you invent. Give it inputs inside ( ), and use return to give an answer back. Always close it with end.',
    code: 'function double(n)\n  return n * 2\nend\n\nWrite(double(4))\nWrite(double(double(4)))',
  },
  {
    title: '7. Items',
    text: 'An item is a thing with properties, written as name: value on the lines under it. It needs no end: it stops by itself at the first line that is not name: value. Read or change properties with a dot. colors, material and texture are built in, and you can add your own.',
    code: 'item Crate\n  colors: "brown"\n  material: "wood"\n  weight: 5\n\nWrite(Crate.material)\nCrate.weight = Crate.weight + 1\nWrite(Crate.weight)',
  },
  {
    title: '8. Chance and Wait',
    text: 'math.randomInt(1, 6) rolls a die. Wait(1) pauses the script for 1 second, so things happen one after another.',
    code: 'Write("Rolling...")\nWait(1)\nWrite("You rolled", math.randomInt(1, 6))',
  },
  {
    title: '9. Colors',
    text: 'A colour is text in quotes. There are three ways to write one. A name: "orange" (about 140 names work, see Help > Colors). A hex code: # and six characters, two each for red, green and blue, from 00 (none) to ff (full). So "#ff8800" is full red, some green, no blue = orange, and "#16222f" is a very dark blue. Or rgb(red, green, blue) with numbers 0 to 255 inside the quotes.',
    code: 'canvas(300, 100)\nDraw.clear("black")\nDraw.rect(10, 10, 60, 60, "orange")\nDraw.rect(80, 10, 60, 60, "#ff8800")\nDraw.rect(150, 10, 60, 60, "rgb(30, 144, 255)")\nDraw.rect(220, 10, 60, 60, "#16222f")',
  },
  {
    title: '10. Draw and move',
    text: 'canvas makes a drawing area. forever runs its lines again and again, once per frame, so you can move things. Hold the arrow keys (click away from the editor first).',
    code: 'canvas(300, 160)\nx = 20\nforever\n  claim key.down("right")\n    x = x + 3\n  end\n  claim key.down("left")\n    x = x - 3\n  end\n  Draw.clear("midnightblue")\n  Draw.rect(x, 60, 40, 40, "orange")\nend',
  },
  {
    title: '11. A web page',
    text: 'page, heading, text and button build a web page. when runs its lines each time a button is clicked. style changes how something looks.',
    code: 'page("Hello page")\nheading("My page")\nnote = text("Nothing yet")\ngo = button("Press me")\nstyle(note, "color", "#c84a05")\nwhen go\n  note.text = "You pressed it!"\nend',
  },
];
