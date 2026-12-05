import { t, type MessageKey } from '../i18n/strings'
import type { Locale } from '../i18n/languages'
// One character is one pixel. Ink outlines, two food tones, an accent and paper.
// Keep the original drawings on a 16 × 16 grid so small sizes remain legible.
type Sprite = { pixels: string; tone: string; accent: string; names: string }

const sprites = {
  chicken: {
    tone: '#de8f52',
    accent: '#e9b864',
    names: 'chicken chickens turkey poultry drumstick pollo pollos pechuga pechugas muslo muslos pavo alitas',
    pixels: `
........#####
......##++---#
.....#+++---++#
....#++++*+++o#
....#+++**++oo#
....#++++++ooo#
.....#++ooooo#
.....##ooooo#
....#--#####
...#--#
.##--#
#---#
#---#
.##--#
...##`,
  },
  fish: {
    tone: '#7fa7ab',
    accent: '#d48760',
    names:
      'fish seafood salmon tuna trout sardine sardines shrimp prawn prawns cod hake tilapia pescado salmones atun trucha sardina sardinas merluza bacalao gambas marisco',
    pixels: `
......####
.....#**o#.
....##ooo###.
#..#+++++---##.
#o#++++++--+++#.
#oo#++++o#++#++#
.#o#++o++#+++++#
#oo#+++oo#+++o#
#o#.##ooo#oo##.
#.....#oo###.
.......##`,
  },
  nut: {
    tone: '#cd995e',
    accent: '#a37047',
    names:
      'almond almonds walnut walnuts nut nuts peanut peanuts cashew cashews pistachio pistachios hazelnut hazelnuts almendra almendras nuez nueces cacahuete cacahuetes anacardo anacardos avellana avellanas pistacho pistachos',
    pixels: `
.........###
.......##++#
......#++-+#
.....#++-+o#
....#++-+o+#
...#++-++o+#
..#++-++o+o#
.#++-++o++o#
.#++++o++o#
#++++o++oo#
#o++o++oo#
#oo+++oo#
.#ooooo#
..#####`,
  },
  yogurt: {
    tone: '#8fa9ce',
    accent: '#c76b78',
    names: 'yogurt yogurts yoghurt yoghurts yogur yogures skyr kefir',
    pixels: `
..........##.
.........#-#
........#-#.
.###########.
#-----------#
.###########.
.#o++++++-#.
.#+++++++-#.
..#-***--#..
..#**-**-#..
..#-***--#..
..#+++++o#..
...#ooo+#...
...#####`,
  },
  grain: {
    tone: '#d8b15f',
    accent: '#8d9f57',
    names:
      'oat oats oatmeal wheat rye barley cereal cereals granola quinoa avena copos trigo centeno cebada cereales',
    pixels: `
........##..
.......#++#.
.......#-+#.
....##.#oo#.
...#-+#.##..
...#++#.#.##.
....#oo###-+#
..##.##.#++#
.#-+#.#.#o#.
.#++o#.###..
..#oo#.#.##.
...##.###-+#
.....##+++#
....#*####.
...#*#.....
...##`,
  },
  berry: {
    tone: '#8394c6',
    accent: '#80975c',
    names:
      'blueberry blueberries raspberry raspberries blackberry blackberries strawberry strawberries berry berries arandano arandanos mora moras fresa fresas frambuesa frambuesas uva uvas',
    pixels: `
.......##...
....###**#..
....#***#...
..####*####.
.#--++#++-+#.
#--++++#++-+#
#++#++o#++++#
#++++oo#o#oo#
.#++oo###oo#.
..####++-##..
....#--++++#.
....#+++#+o#.
....#++++oo#.
.....#oooo#..
......####`,
  },
  rice: {
    tone: '#94a6b0',
    accent: '#d7b993',
    names: 'rice arroz arroces risotto',
    pixels: `
.....####....
...##----##..
..#--*--*--#.
.#-*---*----#.
#----*---*---#
##############
#--+++++++++o#
.#++++-+++oo#.
.#o++++++ooo#.
..#oooooooo#..
...##oooo##...
.....####`,
  },
  potato: {
    tone: '#c69766',
    accent: '#b57850',
    names: 'potato potatoes yam yams boniato boniatos batata batatas patata patatas papa papas',
    pixels: `
......######.
....##+++--+#.
...#+++--++++#
..#++--++*+++#
.#+++++++*++o#
.#+++**+++++o#
#++*++++++oo#.
#+++++*+++oo#.
#o++++++++o#..
.#oo++++oo#...
..##oooo##....
....####`,
  },
  leaf: {
    tone: '#89ae6a',
    accent: '#bcd084',
    names:
      'spinach kale lettuce cabbage broccoli greens chard salad espinaca espinacas lechuga lechugas brocoli col rucula acelga acelgas ensalada',
    pixels: `
........#####
.....###**++#
....#**++++o#
...#*++o+++o#
..#*+++o++oo#
..#+++o++oo#.
.#*++++o+oo#.
.#++o+o+oo#..
.#++oo+oo#...
..#oo+oo#....
...#oo##.....
..#*##.......
.#*#.........
.##`,
  },
  apple: {
    tone: '#d87764',
    accent: '#829e60',
    names: 'apple apples manzana manzanas pear pears pera peras',
    pixels: `
.......#..##..
......#o##**#.
.......##***#.
..####.#####..
.#++--#+++++#.
#++--+++++++o#
#+--++++++++o#
#+++++++++++o#
#++++++++++oo#
.#+++++++ooo#.
.#o++++++ooo#.
..#oo++oooo#..
...##oo#oo#...
.....##.##`,
  },
  banana: {
    tone: '#e2bb58',
    accent: '#b28146',
    names: 'banana bananas platano platanos cambur guineo',
    pixels: `
..........###.
..........#*#.
..........#+#.
..........#-+#
..........#-+#
.........#-++#
........#-+++#
.#.....#-+++o#
#*#####-+++o#.
.#++--++++oo#.
..#+++++ooo#..
...#ooooo##...
....#####`,
  },
  avocado: {
    tone: '#9abd70',
    accent: '#af784d',
    names: 'avocado avocados aguacate aguacates palta paltas guacamole',
    pixels: `
......###....
.....#+++#...
.....#+-+#...
....#+--++#..
....#+--++#..
...#+---+++#.
..#+----+++o#
.#+--***-++o#
#+--*****-+o#
#+--**o**-+o#
#++-**oo*-+o#
#o++-***-++o#
.#oo+++++oo#.
..##ooooo##..
....#####`,
  },
  egg: {
    tone: '#e8d6a8',
    accent: '#e2a53e',
    names: 'egg eggs omelet omelette huevos huevo tortilla tortillas',
    pixels: `
.....####....
...##----##..
..#--------#.
..#---***---#.
.#---**-**--#.
#----*****---#
#----**oo*---#
#-----***--++#
.#-------+++#
..#----++++#.
...##++++##..
.....####`,
  },
  bread: {
    tone: '#c28e58',
    accent: '#e5c28a',
    names:
      'bread toast sandwich sandwiches sourdough baguette bagel buns pan panes tostada tostadas bocadillo bocadillos hamburguesa burger',
    pixels: `
....######....
..##++--++##..
.#++******++#.
#+**------**+#
#+*--*-----*o#
#o*-----*--*o#
.#*--*-----*#.
.#*-----*--*#.
.#*-*------*#.
.#**-----***#.
.#oo*****ooo#.
..##########`,
  },
  dairy: {
    tone: '#9daec6',
    accent: '#7398b0',
    names: 'milk leche leches nata cream buttermilk',
    pixels: `
..########..
..#------#..
..########..
..#--#++o#..
.#--#++++o#.
#--#++++++o#
############
#--++++#ooo#
#--+**+#o+o#
#--***+#ooo#
#--+**+#o+o#
#-+++++#ooo#
#++++++#ooo#
############`,
  },
  cheese: {
    tone: '#e3b457',
    accent: '#bf8642',
    names: 'cheese cheeses cheddar mozzarella feta parmesan queso quesos',
    pixels: `
........###..
......##--+#.
....##--*+++#.
..##----++*++#
##---*+++++++#
##############
#++**++++--++#
#++*o++++++*+#
#+++++++**+++#
#o+++*++oo++o#
##############`,
  },
  coffee: {
    tone: '#a6b6b0',
    accent: '#a77353',
    names: 'coffee espresso cappuccino latte tea matcha te cafe cafes infusiones infusion',
    pixels: `
....#...#....
...#...#.....
....#...#....
.##########..
#**********#.
.###########..
.#--+++++o###.
.#-++++++o#-+#
.#-++++++o#-+#
.#+++++++o###.
..#+++++oo#...
...#ooooo#....
.############.
..#oooooooo#..
...########`,
  },
  tomato: {
    tone: '#df7f65',
    accent: '#798e54',
    names: 'tomato tomatoes tomate tomates pimiento pimientos peppers',
    pixels: `
.......##.....
...##.#*#..##.
...#**#*###*#.
..###*****###.
.#+++#*#*#+++#.
#++--+#++#+++o#
#+--+++++++++o#
#++++++++++++o#
#+++++++++++oo#
.#++++++++ooo#.
..#o++++oooo#..
...##ooooo##...
.....#####`,
  },
  steak: {
    tone: '#ce7b77',
    accent: '#efc3ab',
    names: 'steak beef pork ham bacon lamb meat carne ternera cerdo cordero bistec filete jamon lomo',
    pixels: `
.....######....
...##----**##..
..#-+++**++**#.
.#-+++**++++*#.
#-*++**++-#-+*#
#-*++*+++-#-+*#
#-+++++++---*#.
#o*+++***++*#..
.#o***###**#...
..#ooo#..##....
...###`,
  },
  pasta: {
    tone: '#d6ac64',
    accent: '#c57654',
    names:
      'pasta spaghetti macaroni noodles noodle penne fusilli ravioli espagueti espaguetis espaguetti macarrones fideos',
    pixels: `
....######...
...#--++--#..
..#++##++#+#.
.#++#++##+++#.
.#-#+**+++#-#.
#-++*oo*#+++-#
#++#+**++#+++#
##############
#--+++++++++o#
.#++++++++oo#.
..#ooooooo##..
...#######`,
  },
  bean: {
    tone: '#bc8274',
    accent: '#dbb193',
    names:
      'bean beans lentil lentils chickpea chickpeas tofu soy judia judias alubia alubias frijol frijoles lenteja lentejas garbanzo garbanzos soja',
    pixels: `
....######..
..##--***+#.
.#--*+++++o#
#--+++++ooo#
#-+++oo####.
#++++o#.....
#++++oo#....
#o++++oo#...
.#o++++oo#..
..#oooooo#..
...######`,
  },
  water: {
    tone: '#8fb6c5',
    accent: '#75a9b5',
    names: 'agua water zumo juice jugo refresco soda',
    pixels: `
############
#----------#
.#-+++++o+#.
.#++++++++#.
.#-+++++++#
.#-++++++o#
..#-++++o#..
..#-++++o#..
..#+++++o#..
..#++++oo#..
...######`,
  },
  sweet: {
    tone: '#b38b71',
    accent: '#cc7b72',
    names:
      'chocolate cookie cookies biscuit biscuits cake brownie dulce tarta bizcocho galleta galletas postre',
    pixels: `
...########.
..#---#---o#
..#+++#+++o#
..#ooo#oooo#
..##########
..#---#---o#
..#+++#+++o#
..##########
..#**---***#
..#****--**#
..#o****--*#
..#oo****--#
..##########`,
  },
  oil: {
    tone: '#bdaf65',
    accent: '#849759',
    names: 'oil oils aceite aceites vinaigrette vinagreta',
    pixels: `
....#####....
....#ooo#....
.....#-#.....
.....#-#.....
....#-++#....
...#-++oo#...
..#-++++oo#..
..#-++++oo#..
..#---**oo#..
..#--***oo#..
..#---*-oo#..
..#-++++oo#..
..#ooooooo#..
...#######`,
  },
  carrot: {
    tone: '#e39858',
    accent: '#80a26a',
    names: 'carrot carrots zanahoria zanahorias',
    pixels: `
..........##..
.......##.#*#.
.......#*##*#.
.......#**#*###
......###***#*#
.....#--+###*#.
....#--+++o##..
....#+++o+o#...
...#++++oo#....
...#++o+o#.....
..#++++o#......
..#++oo#.......
.#++oo#........
.#oo##.........
.###`,
  },
  citrus: {
    tone: '#e4a64f',
    accent: '#83a565',
    names:
      'orange oranges mandarin mandarins clementine lemon naranja naranjas mandarina mandarinas limon limones',
    pixels: `
......##.....
......#o####.
......#**++#.
...######*#..
..#++--++##..
.#++--+++++#.
#++--+++++++#
#+++++++o+++#
#+++++++++oo#
#+++++o+++oo#
.#+++++++oo#.
..#ooooooo#..
...#######`,
  },
  pizza: {
    tone: '#dfb66c',
    accent: '#c76f57',
    names: 'pizza pizzas',
    pixels: `
...####........
..#--++####....
.#--+++++++###.
.#++**+++--++o#
..#**o*++++oo#.
..#++*+++*++#..
...#++++**+#...
...#++*+oo#....
....#**++#.....
....#+oo#......
.....#o#.......
.....##`,
  },
  bowl: {
    tone: '#93a5b7',
    accent: '#899d67',
    names: 'bowl bowls bol poke soup soups stew sopa sopas crema guiso pure',
    pixels: `
.........##...
........#-#...
...###.#-#....
..#***##-###..
.#*o**#+**++#.
#-o***+++**+-#
##############
#--+++++++++o#
.#-+++++++oo#.
..#++++++oo#..
...#oooooo#...
....######`,
  },
  plate: {
    tone: '#a9b3b0',
    accent: '#d5b97c',
    names: '',
    pixels: `
.....###.....
.....#*#.....
....#####....
...#-++++#...
..#-++++++#..
.#-++++++oo#.
.#+++++++oo#.
#+++++++oooo#
#############
#-----------#
.###########`,
  },
} as const satisfies Record<string, Sprite>

export const iconNames = {
  apple: 'iconApple',
  banana: 'iconBanana',
  citrus: 'iconCitrus',
  berry: 'iconBerry',
  avocado: 'iconAvocado',
  nut: 'iconNut',
  tomato: 'iconTomato',
  leaf: 'iconLeaf',
  carrot: 'iconCarrot',
  potato: 'iconPotato',
  bean: 'iconBean',
  grain: 'iconGrain',
  chicken: 'iconChicken',
  steak: 'iconSteak',
  fish: 'iconFish',
  egg: 'iconEgg',
  cheese: 'iconCheese',
  yogurt: 'iconYogurt',
  dairy: 'iconDairy',
  coffee: 'iconCoffee',
  water: 'iconWater',
  oil: 'iconOil',
  sweet: 'iconSweet',
  bread: 'iconBread',
  rice: 'iconRice',
  pasta: 'iconPasta',
  pizza: 'iconPizza',
  bowl: 'iconBowl',
  plate: 'iconPlate',
} as const satisfies Record<keyof typeof sprites, MessageKey>
type FoodKind = keyof typeof sprites
const words = new Map<string, FoodKind>()
function draw(sprite: Sprite) {
  const rows = sprite.pixels.trim().split('\n')
  const x = Math.floor((16 - Math.max(...rows.map((r) => r.length))) / 2)
  const y = Math.floor((16 - rows.length) / 2)
  const paths = { '#': '', o: '', '+': '', '*': '', '-': '' }
  for (const [i, row] of rows.entries()) {
    for (const run of row.matchAll(/([#o+*\-])\1*/g)) {
      paths[run[1] as keyof typeof paths] +=
        `M${x + run.index} ${y + i}h${run[0].length}v1h-${run[0].length}z`
    }
  }
  return { paths, tone: sprite.tone, accent: sprite.accent }
}
export const foodDrawings = Object.fromEntries(
  Object.entries(sprites).map(([key, sprite]) => {
    for (const word of sprite.names.split(' ').filter(Boolean)) words.set(word, key as FoodKind)
    return [key, draw(sprite)]
  }),
) as Record<FoodKind, ReturnType<typeof draw>>

function normalizeName(name: string) {
  return name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

const localNames = new Map<Locale, { name: string; kind: FoodKind }[]>()
function matchLocalName(name: string, locale: Locale) {
  let labels = localNames.get(locale)
  if (!labels) {
    labels = (Object.keys(iconNames) as FoodKind[]).map((kind) => ({
      kind,
      name: normalizeName(t(locale, iconNames[kind])),
    }))
    // Match compound names such as "pomme de terre" before the shorter "pomme".
    labels.sort((a, b) => b.name.length - a.name.length)
    localNames.set(locale, labels)
  }
  const compact = locale === 'ja' || locale === 'zh'
  return labels.find((label) =>
    compact ? name.includes(label.name) : (' ' + name + ' ').includes(' ' + label.name + ' '),
  )?.kind
}

export function foodKind(name: string, recipe = false, locale: Locale = 'en'): FoodKind {
  const normalized = normalizeName(name)
  const tokens = normalized.split(' ')
  if (tokens.some((token) => token === 'bol' || token === 'bowl' || token === 'bowls')) return 'bowl'
  if (locale !== 'en' && locale !== 'es') {
    const localized = matchLocalName(normalized, locale)
    if (localized) return localized
  }
  for (const token of tokens) {
    const kind = words.get(token)
    if (kind) return kind
  }
  return recipe ? 'bowl' : 'plate'
}
