// The built-in food list: names, emoji icons, the portions each food offers, and search aliases.
// It is for *remembering what you ate* quickly — nutrition numbers live in MyFitnessPal.
// No list holds every food in the world, so anything missing can be typed or saved as "My food".
//
// Format, one food per line:   Name | emoji | unit set (see units.js) | aliases, comma separated
// Food ids are "<category>.<slug of name>". Keep names stable: saved entries and your
// "usual" foods refer to these ids. Checked by tests/unit/crumbs-catalog.test.mjs.

import { UNIT_SETS } from './units.js';

export const CATEGORIES = [
  { id: 'fruit', name: 'Fruits', emoji: '🍎' },
  { id: 'veg', name: 'Vegetables', emoji: '🥦' },
  { id: 'bread', name: 'Bread & Bakery', emoji: '🍞' },
  { id: 'grains', name: 'Rice, Pasta & Potatoes', emoji: '🍚' },
  { id: 'breakfast', name: 'Breakfast & Cereal', emoji: '🥣' },
  { id: 'meat', name: 'Meat', emoji: '🥩' },
  { id: 'poultry', name: 'Chicken & Turkey', emoji: '🍗' },
  { id: 'seafood', name: 'Fish & Seafood', emoji: '🐟' },
  { id: 'eggs', name: 'Eggs', emoji: '🥚' },
  { id: 'dairy', name: 'Milk, Yogurt & Cheese', emoji: '🧀' },
  { id: 'plant', name: 'Beans, Tofu & Plant Protein', emoji: '🫘' },
  { id: 'nuts', name: 'Nuts & Seeds', emoji: '🥜' },
  { id: 'snacks', name: 'Snacks', emoji: '🍿' },
  { id: 'sweets', name: 'Chocolate & Candy', emoji: '🍫' },
  { id: 'desserts', name: 'Desserts & Sweet Bakes', emoji: '🍰' },
  { id: 'drinks', name: 'Drinks', emoji: '☕' },
  { id: 'alcohol', name: 'Alcohol', emoji: '🍺' },
  { id: 'fastfood', name: 'Fast Food & Takeout', emoji: '🍔' },
  { id: 'sandwiches', name: 'Sandwiches & Wraps', emoji: '🥪' },
  { id: 'dishes', name: 'Home Meals & Salads', emoji: '🍽️' },
  { id: 'soups', name: 'Soups, Stews & Chili', emoji: '🍜' },
  { id: 'asian', name: 'East & Southeast Asian', emoji: '🥢' },
  { id: 'southasian', name: 'Indian & South Asian', emoji: '🍛' },
  { id: 'latin', name: 'Mexican & Latin American', emoji: '🌮' },
  { id: 'mideast', name: 'Mediterranean & Middle Eastern', emoji: '🧆' },
  { id: 'african', name: 'African & Caribbean', emoji: '🌍' },
  { id: 'european', name: 'European', emoji: '🥨' },
  { id: 'sauces', name: 'Sauces, Dips & Dressings', emoji: '🥫' },
  { id: 'seasonings', name: 'Seasonings, Herbs & Spices', emoji: '🧂' },
  { id: 'fats', name: 'Butter, Oil & Sweeteners', emoji: '🧈' },
  { id: 'supplements', name: 'Protein & Supplements', emoji: '💪' },
];

const RAW = {
  fruit: `
Apple|🍎|whole|red apple, gala, fuji, honeycrisp
Green apple|🍏|whole|granny smith
Banana|🍌|whole
Orange|🍊|whole|navel
Clementine|🍊|whole|mandarin, tangerine, cutie, satsuma
Grapefruit|🍊|halfFruit
Lemon|🍋|whole
Lime|🍋|whole
Grapes|🍇|berry|green grapes, red grapes
Strawberries|🍓|berry|strawberry
Blueberries|🫐|berry|blueberry
Raspberries|🍓|berry|raspberry
Blackberries|🫐|berry|blackberry
Cherries|🍒|berry|cherry
Mixed berries|🍓|berry|berry mix
Watermelon|🍉|melon
Cantaloupe|🍈|melon|rockmelon, muskmelon
Honeydew melon|🍈|melon|honeydew
Pineapple|🍍|melon
Mango|🥭|whole
Peach|🍑|whole
Nectarine|🍑|whole
Plum|🍑|whole
Apricot|🍑|whole
Pear|🍐|whole
Kiwi|🥝|whole|kiwifruit
Avocado|🥑|avocado
Coconut meat|🥥|dried|fresh coconut
Pomegranate seeds|🍎|berry|pomegranate, arils
Papaya|🥭|melon
Guava|🍐|whole
Passion fruit|🍈|whole|maracuya, lilikoi
Dragon fruit|🐉|whole|pitaya, pitahaya
Lychee|🍒|berry|litchi, lichee
Persimmon|🍊|whole
Figs|🍐|whole|fig
Dates|🌴|roll|medjool, date
Jackfruit|🍈|berry
Starfruit|⭐|whole|carambola
Plantain|🍌|whole
Raisins|🍇|dried|raisin
Dried cranberries|🍒|dried|craisins
Dried mango|🥭|dried
Prunes|🍑|dried|dried plums
Dried apricots|🍑|dried
Banana chips|🍌|dried
Applesauce|🍎|pouch|apple sauce, applesauce pouch
Fruit cup|🍑|pouch|fruit cocktail, diced peaches, mandarin cup
Fruit salad|🍓|berry|fruit bowl
`,
  veg: `
Broccoli|🥦|veg
Cauliflower|🥦|veg
Carrots|🥕|veg|carrot
Baby carrots|🥕|snackVeg
Celery|🥬|stalk|celery sticks
Cucumber|🥒|veg|cucumber slices
Tomato|🍅|veg|tomatoes
Cherry tomatoes|🍅|snackVeg|grape tomatoes
Lettuce|🥬|leafy|iceberg
Romaine lettuce|🥬|leafy|romaine
Spinach|🥬|leafy|baby spinach
Kale|🥬|leafy
Mixed greens|🥬|leafy|spring mix, salad greens, mesclun
Arugula|🥬|leafy|rocket
Cabbage|🥬|veg|red cabbage
Bok choy|🥬|veg|pak choi
Brussels sprouts|🥬|veg|brussel sprouts
Collard greens|🥬|leafy|collards
Green beans|🫛|veg|string beans
Peas|🫛|veg|green peas
Snap peas|🫛|veg|snow peas, sugar snap
Corn on the cob|🌽|ear|corn, sweet corn
Corn kernels|🌽|veg|canned corn, frozen corn
Bell pepper|🫑|veg|red pepper, green pepper, capsicum
Jalapeño|🌶️|snackVeg|jalapeno, chili pepper
Onion|🧅|veg|red onion, white onion
Green onion|🧅|stalk|scallion, spring onion
Garlic|🧄|clove
Ginger|🫚|clove|ginger root
Mushrooms|🍄|veg|mushroom, button mushroom, portobello
Zucchini|🥒|veg|courgette
Butternut squash|🎃|veg|squash, winter squash
Pumpkin|🎃|veg
Eggplant|🍆|veg|aubergine
Asparagus|🌱|spear
Beets|🥗|veg|beetroot
Radishes|🥗|snackVeg|radish
Okra|🥒|veg
Artichoke|🌿|veg|artichoke hearts
Leeks|🧅|veg|leek
Parsnips|🥕|veg|parsnip
Bean sprouts|🌱|leafy|sprouts
Mixed vegetables|🥗|veg|frozen vegetables, veggies
Stir-fry vegetables|🥦|veg|stir fry veggies
Roasted vegetables|🥕|veg|roast veggies
Steamed vegetables|🥦|veg
Olives|🫒|snackVeg|black olives, kalamata
Pickles|🥒|spear|pickle, dill pickle, gherkin
Sauerkraut|🥬|side
`,
  bread: `
White bread|🍞|bread|bread, sandwich bread, toast
Whole wheat bread|🍞|bread|wheat bread, brown bread, wholemeal
Multigrain bread|🍞|bread|seeded bread
Sourdough bread|🍞|bread|sourdough
Rye bread|🍞|bread|pumpernickel
Brioche|🍞|bread
Challah|🍞|bread
Toast with butter|🍞|bread|buttered toast
Bagel|🥯|bagel
English muffin|🥯|bagel
Croissant|🥐|pastry
Baguette|🥖|bread|french bread
Ciabatta|🥖|roll
Focaccia|🍞|bread
Dinner roll|🍞|roll|roll, bread roll
Hamburger bun|🍞|roll|bun, burger bun
Hot dog bun|🍞|roll
Biscuit|🍞|roll|buttermilk biscuit
Cornbread|🌽|bread
Garlic bread|🥖|bread|garlic toast
Pita bread|🫓|tortilla|pita
Naan|🫓|tortilla|nan
Flour tortilla|🫓|tortilla|tortilla
Corn tortilla|🫓|tortilla
Large wrap tortilla|🌯|tortilla|wrap, burrito tortilla
Flatbread|🫓|tortilla|lavash
Soft pretzel|🥨|pastry|pretzel, auntie annes
Breadsticks|🥖|roll|bread sticks
Blueberry muffin|🧁|pastry|muffin
Chocolate chip muffin|🧁|pastry
Banana bread|🍞|bread
Scone|🍞|pastry
Crumpet|🍞|roll
Matzo|🫓|tortilla|matzah, matza
`,
  grains: `
White rice|🍚|grain|rice, steamed rice
Brown rice|🍚|grain
Jasmine rice|🍚|grain
Basmati rice|🍚|grain
Rice pilaf|🍚|grain|pilaf
Spaghetti|🍝|grain|pasta, noodles
Penne pasta|🍝|grain|pasta, macaroni, rigatoni, rotini
Whole wheat pasta|🍝|grain
Egg noodles|🍜|grain
Couscous|🍚|grain
Quinoa|🍚|grain
Bulgur|🌾|grain|burghul
Barley|🌾|grain
Farro|🌾|grain
Polenta|🌽|grain
Baked potato|🥔|roll|jacket potato
Mashed potatoes|🥔|side|mash
Roasted potatoes|🥔|side|roast potatoes
Boiled potatoes|🥔|side|potatoes
Sweet potato|🍠|whole|yam
Sweet potato fries|🍠|fries
Hash browns|🥔|generic|hashbrown, home fries
Tater tots|🥔|nuggets|tots
Gnocchi|🥔|grain
Stuffing|🍞|side|dressing, thanksgiving stuffing
`,
  breakfast: `
Cereal|🥣|cereal|breakfast cereal
Corn flakes|🥣|cereal|cornflakes
Frosted flakes|🥣|cereal
Toasted oat cereal|🥣|cereal|cheerios, oat rings
Bran flakes|🥣|cereal|raisin bran
Granola|🥣|cereal
Muesli|🥣|cereal
Oatmeal|🥣|oats|porridge, oats
Instant oatmeal packet|🥣|oats|quaker packet
Overnight oats|🥣|yogurt
Grits|🥣|cereal
Cream of wheat|🥣|cereal|farina
Chia pudding|🥣|yogurt
Pancakes|🥞|generic|pancake, hotcakes, flapjacks
Waffles|🧇|roll|waffle, eggo
French toast|🍞|bread
Crepe|🥞|roll|crepes
Breakfast burrito|🌯|wrap
Breakfast sandwich|🥪|sandwich|egg mcmuffin, bacon egg and cheese, sausage egg and cheese
Bagel with cream cheese|🥯|bagel|bagel and cream cheese, schmear
Avocado toast|🥑|bread
Yogurt parfait|🍨|yogurt|parfait
Smoothie bowl|🥣|bowl
Acai bowl|🥣|bowl|açaí
Breakfast potatoes|🥔|side
Toaster pastry|🍞|pastry|pop tart, poptart
Biscuits and gravy|🍞|dish|sausage gravy
`,
  meat: `
Steak|🥩|meat|sirloin, strip steak, new york strip
Ribeye steak|🥩|meat|rib eye
Filet mignon|🥩|meat|tenderloin
Flank steak|🥩|meat|skirt steak
Ground beef|🥩|ground|minced beef, hamburger meat, 80/20
Lean ground beef|🥩|ground|90/10, 93/7
Beef burger patty|🍔|patty|hamburger patty
Roast beef|🥩|deli|deli roast beef
Beef brisket|🥩|meat|brisket
Pot roast|🍖|meat|roast
Beef short ribs|🍖|wing|short ribs
Meatballs|🍖|wing|meatball
Meatloaf|🍖|slicePiece
Pork chop|🍖|meat
Pork tenderloin|🍖|meat|pork loin
Pulled pork|🍖|ground|bbq pork
Pork ribs|🍖|wing|ribs, baby back ribs, spare ribs
Ham|🍖|meat|ham steak, baked ham
Deli ham|🍖|deli|sliced ham
Bacon|🥓|strip
Canadian bacon|🥓|deli|back bacon
Breakfast sausage links|🌭|link|sausage, sausage link
Sausage patty|🍖|patty|breakfast sausage patty
Italian sausage|🌭|link
Bratwurst|🌭|link|brat
Hot dog (frank only)|🌭|link|frank, wiener, frankfurter
Kielbasa|🌭|link|polish sausage, smoked sausage
Pepperoni|🍕|deli
Salami|🍖|deli
Prosciutto|🍖|deli|cured ham, jamon, parma ham
Bologna|🍖|deli|baloney
Pastrami|🥩|deli
Corned beef|🥩|meat
Luncheon meat|🥫|deli|spam
Lamb chop|🐑|meat|lamb chops
Ground lamb|🐑|ground
Roast lamb|🐑|meat|leg of lamb
Goat meat|🐐|meat|goat
Veal|🥩|meat|veal cutlet
Venison|🦌|meat|deer
Bison|🦬|meat|buffalo meat
Beef liver|🥩|meat|liver
`,
  poultry: `
Chicken breast|🍗|meat|chicken, grilled chicken, baked chicken
Chicken thigh|🍗|meat|thighs
Chicken drumstick|🍗|wing|drumsticks, chicken leg
Chicken wings|🍗|wing|wings
Rotisserie chicken|🍗|meat|roast chicken
Fried chicken|🍗|wing|fried chicken piece
Shredded chicken|🍗|ground|pulled chicken
Ground chicken|🍗|ground
Chicken sausage|🌭|link
Deli chicken|🍗|deli|sliced chicken
Chicken salad|🥗|side
Turkey breast|🦃|meat|roast turkey
Deli turkey|🦃|deli|sliced turkey, turkey lunch meat
Ground turkey|🦃|ground
Turkey burger patty|🦃|patty|turkey burger
Turkey leg|🦃|wing
Turkey sausage|🦃|link
Turkey bacon|🥓|strip
Duck|🦆|meat|duck breast
Cornish hen|🍗|meat|game hen
`,
  seafood: `
Salmon|🐟|fish|baked salmon, grilled salmon
Smoked salmon|🐟|deli|lox, nova
Canned salmon|🥫|canFish
Tuna steak|🐟|fish|ahi
Canned tuna|🥫|canFish|tuna, tuna can
Tuna salad|🐟|side
Cod|🐟|fish
Tilapia|🐟|fish
Halibut|🐟|fish
Mahi-mahi|🐟|fish|mahi mahi, dorado
Trout|🐟|fish
Catfish|🐟|fish
Sea bass|🐟|fish|branzino
Swordfish|🐟|fish
Pollock|🐟|fish
Mackerel|🐟|fish
Sardines|🐟|canFish|sardine
Anchovies|🐟|shell|anchovy
Herring|🐟|fish|pickled herring
Fish sticks|🐟|nuggets|fish fingers
Fried fish|🐟|fish|battered fish
Shrimp|🦐|shell|prawns, prawn
Fried shrimp|🍤|shell|popcorn shrimp, breaded shrimp
Shrimp cocktail|🦐|shell
Crab|🦀|shell|crab meat, crab legs
Crab cakes|🦀|roll|crab cake
Imitation crab|🦀|cheese|surimi, crab stick
Lobster|🦞|shell|lobster tail
Scallops|🐚|shell|scallop
Clams|🐚|shell|clam
Mussels|🐚|shell|mussel
Oysters|🦪|shell|oyster
Calamari|🦑|shell|squid, fried calamari
Octopus|🐙|fish
Crawfish|🦞|shell|crayfish, crawdads
Fish roe|🐟|sauce|caviar, roe, ikura
`,
  eggs: `
Hard-boiled egg|🥚|egg|boiled egg
Fried egg|🍳|egg|sunny side up, over easy
Scrambled eggs|🍳|egg|scrambled egg, eggs, egg
Poached egg|🍳|egg|eggs benedict
Egg whites|🥚|softCheese|liquid egg whites, egg white
Omelet|🍳|eggDish|omelette, plain omelet
Cheese omelet|🍳|eggDish|cheese omelette
Veggie omelet|🍳|eggDish|vegetable omelette, western omelet
Ham and cheese omelet|🍳|eggDish
Egg salad|🥚|side
Deviled eggs|🥚|bagel|deviled egg
Quiche|🥧|slicePiece|quiche lorraine
Frittata|🍳|slicePiece
Egg bites|🥚|roll|sous vide egg bites
`,
  dairy: `
Whole milk|🥛|milk|milk
2% milk|🥛|milk|reduced fat milk
Skim milk|🥛|milk|fat free milk, nonfat milk
Chocolate milk|🥛|milk
Lactose-free milk|🥛|milk|lactaid
Almond milk|🥛|milk
Oat milk|🥛|milk|oatly
Soy milk|🥛|milk
Coconut milk drink|🥥|milk|coconut milk
Half and half|🥛|creamer|half & half
Heavy cream|🥛|creamer|whipping cream, double cream
Coffee creamer|🥛|creamer|creamer, coffee mate
Flavored coffee creamer|🥛|creamer|french vanilla creamer, hazelnut creamer
Whipped cream|🍦|softCheese|cool whip, whipped topping, reddi whip
Sour cream|🥛|softCheese
Greek yogurt (plain)|🥣|yogurt|plain greek yogurt, fage
Greek yogurt (flavored)|🥣|yogurt|vanilla greek yogurt, chobani, oikos
Yogurt|🥣|yogurt|fruit yogurt, yoplait
Skyr|🥣|yogurt|icelandic yogurt, siggis
Kefir|🥛|bottle|drinkable yogurt, yogurt drink
Cottage cheese|🧀|yogurt
Cheddar cheese|🧀|cheese|cheddar, cheese
Mozzarella|🧀|cheese|fresh mozzarella
String cheese|🧀|cheese|cheese stick, mozzarella stick snack
American cheese|🧀|cheese|cheese slice, kraft single
Swiss cheese|🧀|cheese|swiss
Provolone|🧀|cheese
Pepper jack|🧀|cheese|monterey jack
Colby jack|🧀|cheese
Gouda|🧀|cheese
Parmesan|🧀|softCheese|parmigiano, grated parmesan
Feta|🧀|softCheese|feta cheese
Goat cheese|🧀|softCheese|chevre
Cream cheese|🧀|softCheese|philadelphia
Ricotta|🧀|softCheese
Brie|🧀|cheese|camembert
Blue cheese|🧀|softCheese|gorgonzola, roquefort
Shredded cheese|🧀|softCheese|mexican blend, shredded cheddar
Mini cheese round|🧀|roll|babybel
Spreadable cheese wedge|🧀|roll|laughing cow
Cheese curds|🧀|cheese
`,
  plant: `
Black beans|🫘|beans
Pinto beans|🫘|beans
Kidney beans|🫘|beans|red beans
Chickpeas|🫘|beans|garbanzo beans
White beans|🫘|beans|cannellini, navy beans
Lentils|🫘|beans|red lentils, green lentils
Refried beans|🫘|beans
Baked beans|🫘|beans|bush's
Edamame|🫛|berry|soybeans
Tofu|🍢|tofu|firm tofu, silken tofu
Tempeh|🍢|tofu
Seitan|🍢|tofu|wheat gluten
Veggie burger|🍔|patty|vegetable burger, garden burger
Plant-based burger|🍔|patty|beyond burger, impossible burger
Black bean burger|🍔|patty
Plant-based nuggets|🍗|nuggets|vegan nuggets
Plant-based sausage|🌭|link|vegan sausage, beyond sausage
Plant-based ground|🫘|ground|impossible meat, vegan mince
`,
  nuts: `
Almonds|🌰|nut|almond
Peanuts|🥜|nut|peanut
Cashews|🌰|nut|cashew
Walnuts|🌰|nut|walnut
Pecans|🌰|nut|pecan
Pistachios|🌰|nut|pistachio
Macadamia nuts|🌰|nut|macadamia
Hazelnuts|🌰|nut|hazelnut, filbert
Brazil nuts|🌰|nut
Mixed nuts|🌰|nut|nut mix
Honey roasted peanuts|🥜|nut
Chestnuts|🌰|nut|roasted chestnuts
Trail mix|🥜|nut|scroggin, gorp
Peanut butter|🥜|nutButter|pb
Almond butter|🌰|nutButter
Hazelnut chocolate spread|🍫|nutButter|nutella
Powdered peanut butter|🥜|nutButter|pb2, pbfit
Sunflower seeds|🌻|seed
Pumpkin seeds|🎃|seed|pepitas
Chia seeds|🌱|seed|chia
Flaxseed|🌱|seed|flax, linseed
Hemp seeds|🌱|seed|hemp hearts
Sesame seeds|🌱|seed
Shredded coconut|🥥|seed|coconut flakes, desiccated coconut
`,
  snacks: `
Potato chips|🥔|chips|crisps, lays, kettle chips
Tortilla chips|🌽|chips|corn chips, doritos, tostitos
Cheese puffs|🧀|chips|cheetos, cheese curls
Pita chips|🫓|chips
Veggie straws|🥗|chips|veggie chips
Pork rinds|🥓|chips|chicharrones
Pretzels|🥨|chips|pretzel sticks, pretzel twists
Popcorn|🍿|popcorn
Microwave popcorn|🍿|popcorn
Kettle corn|🍿|popcorn
Saltine crackers|🍘|cracker|saltines, soda crackers
Cheese crackers|🧀|cracker|goldfish, cheez-it, cheez its
Graham crackers|🍘|cracker|graham
Wheat crackers|🍘|cracker|triscuit, wheat thins, ritz
Rice cakes|🍘|cracker|rice cake
Rice crackers|🍘|cracker|senbei
Snack mix|🥨|chips|chex mix, party mix, bombay mix
Granola bar|🌾|bar|nature valley, chewy bar, cereal bar
Fruit snacks|🍬|packet|gummy fruit snacks
Fruit leather|🍎|bar|fruit roll-up, fruit strip
Beef jerky|🥩|chips|jerky
Meat stick|🌭|cheese|slim jim, beef stick
Seaweed snacks|🌿|packet|nori snack, roasted seaweed
Roasted chickpeas|🫘|dried|crunchy chickpeas
Wasabi peas|🫛|dried
Cheese and crackers pack|🧀|packet|lunchables, cracker snack pack
Hummus snack cup|🫘|packet|hummus cup
Yogurt-covered raisins|🍇|dried
`,
  sweets: `
Milk chocolate|🍫|choc|chocolate
Dark chocolate|🍫|choc|70% chocolate
White chocolate|🍫|choc
Chocolate candy bar|🍫|bar|snickers, mars bar, twix, milky way, kit kat, kitkat
Peanut butter cups|🍫|candy|reese's, reeses
Candy-coated chocolates|🍬|candy|m&ms, m and m, smarties
Chocolate truffles|🍫|candy|lindt, truffle
Chocolate-covered almonds|🍫|candy
Chocolate-covered pretzels|🥨|candy
Chocolate chips|🍫|seed|choc chips
Fudge|🍫|candy
Gummy bears|🍬|candy|gummies, haribo
Sour candy|🍬|candy|sour patch, sour gummies
Hard candy|🍬|candy|jolly rancher
Lollipop|🍭|candy|lolly, sucker
Jelly beans|🍬|candy
Licorice|🍬|candy|twizzlers, red vines
Caramels|🍬|candy|caramel
Toffee|🍬|candy|butterscotch
Marshmallows|☁️|candy|marshmallow
Candy corn|🍬|candy
Mints|🍬|candy|breath mints, tic tac
Chewing gum|🍬|candy|gum
Peppermint patty|🍬|candy|york
Cotton candy|🍭|candy|candy floss, fairy floss
`,
  desserts: `
Chocolate chip cookie|🍪|cookie|cookie, chocolate chip cookies
Oatmeal raisin cookie|🍪|cookie
Sugar cookie|🍪|cookie
Peanut butter cookie|🍪|cookie
Sandwich cookies|🍪|cookie|oreo, oreos
Shortbread|🍪|cookie
Brownie|🍫|pastry|brownies
Cupcake|🧁|pastry
Chocolate cake|🍰|cake
Birthday cake|🎂|cake|vanilla cake, sheet cake
Cheesecake|🍰|cake
Carrot cake|🍰|cake
Pound cake|🍰|cake
Red velvet cake|🍰|cake
Coffee cake|🍰|cake|crumb cake
Apple pie|🥧|cake
Pumpkin pie|🥧|cake
Pecan pie|🥧|cake
Cherry pie|🥧|cake
Glazed donut|🍩|pastry|doughnut, donut
Frosted donut|🍩|pastry|sprinkle donut, chocolate donut
Filled donut|🍩|pastry|jelly donut, boston cream
Donut holes|🍩|pastry|munchkins, timbits
Cinnamon roll|🥐|pastry|cinnabon, cinnamon bun
Danish pastry|🥐|pastry|danish
Eclair|🥐|pastry|éclair
Ice cream|🍨|iceCream|vanilla ice cream, chocolate ice cream
Soft serve cone|🍦|cone|ice cream cone, soft serve
Ice cream sandwich|🍨|pastry
Ice cream bar|🍦|iceCream|drumstick, magnum
Frozen yogurt|🍦|cone|froyo
Sorbet|🍧|iceCream
Popsicle|🍧|bar|ice pop, ice lolly
Milkshake|🥤|shake|shake
Pudding|🍮|yogurt|chocolate pudding, pudding cup
Gelatin dessert|🍮|yogurt|jello, jell-o
Rice pudding|🍮|yogurt
Cobbler|🥧|side|peach cobbler, crumble, apple crisp
Funnel cake|🍩|pastry
S'mores|🍫|pastry|smores
Waffle cone|🍦|cone
`,
  drinks: `
Water|💧|water|tap water
Sparkling water|🫧|can|seltzer, lacroix, club soda, mineral water
Black coffee|☕|coffee|coffee, drip coffee
Coffee with milk|☕|coffee|coffee with cream
Coffee with cream and sugar|☕|coffee|regular coffee, double double
Espresso|☕|espresso
Americano|☕|cafe
Latte|☕|cafe|caffe latte, flat white, vanilla latte
Cappuccino|☕|cafe
Mocha|☕|cafe|caffe mocha
Iced coffee|🥤|cafe
Cold brew|🥤|cafe
Blended coffee drink|🥤|cafe|frappuccino, frappe
Tea|🍵|coffee|black tea, green tea, herbal tea
Sweet tea|🥤|drinkCup
Iced tea|🥤|drinkCup|arizona
Chai latte|🍵|cafe|chai
Matcha latte|🍵|cafe|matcha
Bubble tea|🧋|cafe|boba, milk tea, pearl milk tea
Hot chocolate|☕|coffee|hot cocoa, cocoa
Orange juice|🧃|drinkCup|oj, juice
Apple juice|🧃|drinkCup
Grape juice|🧃|drinkCup
Cranberry juice|🧃|drinkCup
Lemonade|🍋|drinkCup
Juice box|🧃|box|capri sun
Green juice|🥬|bottle|cold pressed juice
Vegetable juice|🍅|can|v8, tomato juice
Smoothie|🥤|cafe|fruit smoothie, jamba
Cola|🥤|can|coke, coca-cola, pepsi, soda, pop
Diet soda|🥤|can|diet coke, coke zero, pepsi max, zero sugar
Lemon-lime soda|🥤|can|sprite, 7up
Orange soda|🥤|can|fanta
Root beer|🥤|can|a&w
Ginger ale|🥤|can|canada dry
Dr Pepper-style soda|🥤|can|dr pepper
Energy drink|⚡|can|red bull, monster, celsius
Sports drink|🥤|bottle|gatorade, powerade
Coconut water|🥥|bottle
Kombucha|🫙|bottle
Flavored water|💧|bottle|vitamin water, drink mix, mio
Yerba mate|🧉|coffee|mate
`,
  alcohol: `
Beer|🍺|beer|lager, pilsner
Light beer|🍺|beer|bud light, coors light, michelob ultra
IPA|🍺|beer|craft beer, pale ale
Stout|🍺|beer|guinness, porter
Non-alcoholic beer|🍺|beer|na beer, alcohol free beer
Hard seltzer|🫧|can|white claw, truly
Hard cider|🍏|beer|cider
Red wine|🍷|wine|cabernet, merlot, pinot noir
White wine|🍷|wine|chardonnay, sauvignon blanc, pinot grigio
Rosé|🍷|wine|rose wine
Sparkling wine|🍾|wine|champagne, prosecco, cava
Sangria|🍷|wine
Sake|🍶|spirit
Soju|🍶|spirit
Vodka|🥃|spirit
Whiskey|🥃|spirit|whisky, bourbon, scotch, rye
Tequila|🥃|spirit|mezcal
Rum|🥃|spirit
Gin|🍸|spirit
Brandy|🥃|spirit|cognac
Liqueur|🥃|spirit|baileys, kahlua, schnapps
Margarita|🍹|cocktail
Mojito|🍹|cocktail
Piña colada|🍹|cocktail|pina colada
Martini|🍸|cocktail
Old fashioned|🥃|cocktail
Gin and tonic|🍸|cocktail|g&t
Rum and cola|🥃|cocktail|rum and coke, cuba libre
Vodka soda|🍸|cocktail|vodka tonic
Bloody Mary|🍅|cocktail|bloody caesar
Mimosa|🥂|cocktail
Aperol spritz|🍹|cocktail|spritz
Long Island iced tea|🍹|cocktail
Mixed drink|🍹|cocktail|cocktail
Eggnog|🥛|milk
`,
  fastfood: `
Hamburger|🍔|burger|burger
Cheeseburger|🍔|burger
Double cheeseburger|🍔|burger|big mac, whopper, double double
Bacon cheeseburger|🍔|burger
Fried chicken sandwich|🍔|burger|chicken burger, spicy chicken sandwich
Grilled chicken sandwich|🥪|burger
Fish sandwich|🐟|burger|filet-o-fish, fish burger
French fries|🍟|fries|fries, chips
Loaded fries|🍟|fries|chili cheese fries, cheese fries
Onion rings|🧅|fries
Chicken nuggets|🍗|nuggets|mcnuggets, nuggets
Chicken tenders|🍗|nuggets|chicken strips, chicken fingers
Buffalo wings|🍗|nuggets|hot wings, wings
Boneless wings|🍗|nuggets
Hot dog|🌭|burger|hotdog, hot dog with bun
Corn dog|🌭|burger
Cheese pizza|🍕|pizza|pizza
Pepperoni pizza|🍕|pizza
Meat lovers pizza|🍕|pizza|supreme pizza, sausage pizza
Veggie pizza|🍕|pizza
Hawaiian pizza|🍕|pizza|ham and pineapple
Personal pizza|🍕|pizza|personal pan pizza, frozen pizza
Calzone|🍕|sandwich|stromboli
Garlic knots|🥖|roll
Mozzarella sticks|🧀|nuggets
Jalapeño poppers|🌶️|nuggets|jalapeno poppers
Chicken bowl|🍲|bowl|fast casual bowl
Fried chicken meal|🍗|plate|kfc, popeyes
`,
  sandwiches: `
Turkey sandwich|🥪|sandwich|deli sandwich
Ham and cheese sandwich|🥪|sandwich|ham sandwich
BLT|🥓|sandwich|bacon lettuce tomato
Grilled cheese|🧀|sandwich|cheese toastie
PB&J sandwich|🥪|sandwich|peanut butter and jelly, pbj
Peanut butter sandwich|🥜|sandwich
Club sandwich|🥪|sandwich
Tuna sandwich|🥪|sandwich|tuna melt
Chicken salad sandwich|🥪|sandwich
Egg salad sandwich|🥪|sandwich
Roast beef sandwich|🥪|sandwich|french dip
Reuben|🥪|sandwich|reuben sandwich
Philly cheesesteak|🥖|sandwich|cheesesteak
Sub sandwich (6-inch)|🥖|sandwich|subway, hoagie, hero, sub
Sub sandwich (footlong)|🥖|sandwich|footlong
Italian sub|🥖|sandwich|italian hoagie
Meatball sub|🥖|sandwich
Pulled pork sandwich|🍖|sandwich|bbq sandwich
Sloppy joe|🍔|sandwich
Panini|🥪|sandwich|pressed sandwich
Chicken wrap|🌯|wrap|chicken caesar wrap
Veggie wrap|🌯|wrap
Lettuce wrap|🥬|wrap
`,
  dishes: `
Spaghetti with meat sauce|🍝|dish|spaghetti bolognese, spag bol
Spaghetti and meatballs|🍝|dish
Pasta with tomato sauce|🍝|dish|pasta marinara
Mac and cheese|🧀|dish|macaroni and cheese, kraft dinner
Lasagna|🍝|dish|lasagne
Baked ziti|🍝|dish
Fettuccine Alfredo|🍝|dish|alfredo pasta
Chicken Alfredo|🍝|dish
Pasta salad|🍝|side
Macaroni salad|🍝|side
Potato salad|🥔|side
Coleslaw|🥬|side|slaw
Garden salad|🥗|bowl|side salad, green salad, salad
Caesar salad|🥗|bowl
Chicken Caesar salad|🥗|bowl
Grilled chicken salad|🥗|bowl
Cobb salad|🥗|bowl
Grain bowl|🥗|bowl|buddha bowl, power bowl
Chicken and rice|🍚|dish
Chicken stir-fry|🥘|dish|stir fry
Beef stir-fry|🥘|dish
Casserole|🥘|dish|hotdish
Tuna casserole|🥘|dish|tuna noodle casserole
Green bean casserole|🫛|side
Chicken pot pie|🥧|slicePiece|pot pie
Stuffed peppers|🫑|roll
Jambalaya|🥘|dish
Frozen meal|🍱|frozenMeal|tv dinner, lean cuisine, microwave meal
Leftovers|🍽️|dish|leftover
Dinner plate|🍽️|plate|home cooked meal, plate of food
Snack plate|🧀|plate|charcuterie, cheese board, grazing board
`,
  soups: `
Chicken noodle soup|🍜|soup
Tomato soup|🍅|soup
Vegetable soup|🥣|soup
Minestrone|🥣|soup
Lentil soup|🥣|soup
Split pea soup|🥣|soup
Black bean soup|🥣|soup
Clam chowder|🥣|soup|chowder
Corn chowder|🌽|soup
Broccoli cheddar soup|🥦|soup
Potato soup|🥔|soup|loaded potato soup
French onion soup|🧅|soup
Chicken tortilla soup|🥣|soup
Mushroom soup|🍄|soup|cream of mushroom
Butternut squash soup|🎃|soup|pumpkin soup
Matzo ball soup|🥣|soup
Lobster bisque|🦞|soup|bisque
Bone broth|🥣|soup|chicken broth, beef broth, stock
Beef stew|🍲|soup|stew
Chicken stew|🍲|soup
Chili|🌶️|soup|beef chili, chili con carne
Turkey chili|🌶️|soup
Vegetarian chili|🌶️|soup|bean chili
Gumbo|🍲|soup
`,
  asian: `
California roll|🍣|sushi|sushi
Spicy tuna roll|🍣|sushi|sushi roll
Salmon roll|🍣|sushi|salmon avocado roll
Shrimp tempura roll|🍣|sushi
Nigiri|🍣|sushi|salmon nigiri, tuna nigiri
Sashimi|🍣|sushi
Poke bowl|🍣|bowl|poke
Fried rice|🍚|grain|egg fried rice
Chicken fried rice|🍚|grain
Shrimp fried rice|🍚|grain
Sticky rice|🍙|grain|glutinous rice
Rice ball|🍙|roll|onigiri
Ramen|🍜|bowl|tonkotsu, shoyu ramen
Instant noodles|🍜|packet|instant ramen, cup noodles, maruchan
Pho|🍜|bowl|vietnamese noodle soup
Udon|🍜|bowl
Soba|🍜|bowl
Yakisoba|🍜|dish
Pad Thai|🍝|dish
Pad see ew|🍝|dish
Lo mein|🍜|dish
Chow mein|🍜|dish
Rice noodles|🍜|grain|vermicelli, bun
Pancit|🍜|dish|pancit canton, pancit bihon
Japchae|🍜|dish|glass noodles
Dumplings|🥟|dumpling|steamed dumplings, jiaozi
Potstickers|🥟|dumpling|gyoza, fried dumplings
Wontons|🥟|dumpling|wonton
Soup dumplings|🥟|dumpling|xiao long bao
Steamed bun|🥟|roll|bao, pork bun, char siu bao
Egg roll|🌯|roll|eggroll
Spring rolls|🌯|roll|fresh spring roll, summer roll, goi cuon
Lumpia|🌯|roll
General Tso's chicken|🍗|dish|general tsos
Orange chicken|🍊|dish
Sesame chicken|🍗|dish
Kung pao chicken|🌶️|dish
Sweet and sour chicken|🍗|dish|sweet and sour pork
Beef and broccoli|🥦|dish
Mongolian beef|🥩|dish
Teriyaki chicken|🍗|dish|chicken teriyaki
Chicken katsu|🍗|dish|katsu curry
Tonkatsu|🍖|dish|pork cutlet
Tempura|🍤|nuggets|shrimp tempura, vegetable tempura
Bento box|🍱|frozenMeal|bento
Rice bowl|🍚|bowl|donburi, gyudon, oyakodon
Bibimbap|🍲|bowl
Bulgogi|🥩|dish|korean bbq beef
Korean BBQ short ribs|🍖|dish|galbi, kalbi
Korean fried chicken|🍗|nuggets
Kimchi|🥬|side
Kimbap|🍙|sushi|gimbap
Tteokbokki|🍢|dish|rice cakes, topokki
Miso soup|🍲|soup
Wonton soup|🥟|soup
Egg drop soup|🥣|soup
Hot and sour soup|🥣|soup
Tom yum soup|🍲|soup|tom yum
Tom kha gai|🥥|soup|coconut soup
Thai green curry|🍛|dish|green curry
Thai red curry|🍛|dish|red curry, panang
Massaman curry|🍛|dish
Japanese curry rice|🍛|dish|curry rice
Satay|🍢|skewer|chicken satay
Yakitori|🍢|skewer
Chicken adobo|🍗|dish|adobo
Sinigang|🍲|soup
Lechon|🍖|meat|roast pork, crispy pork
Pork belly|🥓|meat|samgyeopsal
Char siu|🍖|deli|bbq pork, cha siu
Peking duck|🦆|meat|roast duck
Mapo tofu|🌶️|dish
Nasi goreng|🍚|dish
Laksa|🍜|bowl
Hainanese chicken rice|🍚|dish|chicken rice
Banh mi|🥖|sandwich|bánh mì
Congee|🥣|bowl|jook, rice porridge, lugaw, arroz caldo
Hot pot|🍲|bowl|hotpot, shabu shabu
Dim sum|🥟|dumpling|siu mai, har gow
Takoyaki|🐙|nuggets|octopus balls
Okonomiyaki|🥞|slicePiece
Tamagoyaki|🍳|slicePiece|japanese omelet
Fish balls|🍢|nuggets|fish cake, kamaboko
Seaweed salad|🌿|side|wakame
Edamame (salted)|🫛|berry|salted edamame
Mochi|🍡|roll|daifuku, mochi ice cream
Mooncake|🥮|slicePiece|moon cake
Dango|🍡|skewer
Egg tart|🥧|roll|dan tat, pastel de nata
Halo-halo|🍧|cone|halo halo
Fortune cookie|🥠|cookie
`,
  southasian: `
Chicken tikka masala|🍛|dish|tikka masala
Butter chicken|🍛|dish|murgh makhani
Chicken curry|🍛|dish|curry
Lamb curry|🍛|dish|rogan josh, mutton curry
Goat curry|🍛|dish
Vegetable curry|🍛|dish
Vegetable korma|🍛|dish|korma
Chana masala|🫘|dish|chole, chickpea curry
Dal|🫘|bowl|daal, dhal, lentil curry, dal makhani
Palak paneer|🥬|dish|saag paneer
Paneer tikka|🧀|skewer|paneer
Aloo gobi|🥔|dish
Biryani|🍚|dish|chicken biryani
Tandoori chicken|🍗|wing|tandoori
Chicken 65|🍗|nuggets
Samosa|🥟|roll|samosas
Pakora|🥟|nuggets|bhaji, onion bhaji
Garlic naan|🫓|tortilla|naan bread
Roti|🫓|tortilla|chapati, phulka
Paratha|🫓|tortilla|aloo paratha
Dosa|🥞|roll|masala dosa
Idli|🍚|roll
Vada|🍩|roll|medu vada
Uttapam|🥞|roll
Pav bhaji|🍛|plate
Chole bhature|🫘|plate
Papadum|🫓|roll|papad, poppadom
Raita|🥣|softCheese
Mango chutney|🥭|sauce|chutney
Mango lassi|🥭|drinkCup|lassi
Masala chai|🍵|coffee|chai tea, karak
Gulab jamun|🍡|roll
Jalebi|🍩|roll
Kheer|🍮|yogurt|rice kheer, payasam
Momos|🥟|dumpling|momo
`,
  latin: `
Beef taco|🌮|taco|taco, ground beef taco
Chicken taco|🌮|taco
Fish taco|🌮|taco
Al pastor taco|🌮|taco|pork taco
Street tacos|🌮|taco|taco de asada
Birria tacos|🌮|taco|quesabirria
Beef burrito|🌯|wrap|burrito
Chicken burrito|🌯|wrap
Bean and cheese burrito|🌯|wrap
Burrito bowl|🥗|bowl|chipotle bowl
Cheese quesadilla|🫓|wrap|quesadilla
Chicken quesadilla|🫓|wrap
Enchiladas|🌯|taco|enchilada
Tamale|🫔|roll|tamales
Nachos|🌽|plate|loaded nachos
Chips and salsa|🌽|chips
Chicken fajitas|🫑|dish|fajitas, steak fajitas
Chimichanga|🌯|wrap
Tostada|🌮|taco
Taquitos|🌯|nuggets|flautas
Taco salad|🥗|bowl
Mexican rice|🍚|grain|spanish rice, red rice
Rice and beans|🫘|dish|arroz con frijoles, gallo pinto, moros
Elote|🌽|ear|mexican street corn, esquites
Carnitas|🍖|ground
Barbacoa|🥩|ground
Carne asada|🥩|meat
Chorizo|🌭|link
Chicken mole|🍗|dish|mole
Chilaquiles|🍳|dish
Huevos rancheros|🍳|dish
Pozole|🍲|soup|posole
Menudo|🍲|soup
Sopes|🫓|roll
Gorditas|🫓|roll
Pupusa|🫓|roll|pupusas
Arepa|🫓|roll|arepas
Empanada|🥟|roll|empanadas
Arroz con pollo|🍚|dish
Ropa vieja|🥩|dish
Cuban sandwich|🥪|sandwich|cubano
Fried plantains|🍌|side|maduros, platanos fritos, dodo
Tostones|🍌|roll|patacones
Yuca|🥔|side|cassava
Ceviche|🐟|side
Lomo saltado|🥩|dish
Feijoada|🫘|dish
Cheese bread|🧀|roll|pao de queijo
Queso fresco|🧀|cheese
Churros|🥖|roll|churro
Flan|🍮|slicePiece
Tres leches cake|🍰|cake
Alfajores|🍪|cookie|alfajor
Dulce de leche|🍯|jam
Horchata|🥛|drinkCup
Agua fresca|🍉|drinkCup|jamaica, tamarindo
`,
  mideast: `
Falafel|🧆|nuggets
Falafel wrap|🌯|wrap|falafel pita
Gyro|🥙|sandwich|gyros
Chicken shawarma|🥙|sandwich|shawarma wrap
Beef shawarma|🥙|sandwich
Doner kebab|🥙|sandwich|döner, donair
Shawarma plate|🍽️|plate|mediterranean plate
Chicken kebab|🍢|skewer|shish tawook, chicken skewer, souvlaki
Lamb kebab|🍢|skewer|shish kebab, beef kebab
Kofta|🍢|skewer|kofte, kafta
Greek salad|🥗|bowl|horiatiki
Tabbouleh|🥗|side|tabouli
Fattoush|🥗|bowl
Baba ganoush|🍆|dip|baba ghanoush, eggplant dip
Tzatziki|🥒|dip
Labneh|🥣|dip
Stuffed grape leaves|🍃|roll|dolma, dolmades
Spanakopita|🥧|roll|spinach pie
Moussaka|🍆|slicePiece
Shakshuka|🍳|dish|shakshouka
Halloumi|🧀|deli
Mujadara|🫘|side
Tagine|🍲|dish|chicken tagine
Manakish|🫓|roll|zaatar bread, manaeesh
Lahmacun|🫓|roll|turkish pizza
Mezze platter|🍽️|plate|meze
Baklava|🍯|roll
Halva|🍯|roll|halwa
Kunafa|🍯|slicePiece|knafeh, kanafeh
Turkish delight|🍬|candy|lokum
Turkish coffee|☕|espresso|arabic coffee
Mint tea|🍵|coffee|moroccan tea
`,
  african: `
Jollof rice|🍚|grain|jollof
Fufu|🍚|roll|pounded yam, banku
Ugali|🍚|side|nshima, pap, sadza
Egusi soup|🍲|soup|egusi
Pepper soup|🌶️|soup
Groundnut stew|🥜|soup|peanut stew, maafe
Suya|🍢|skewer
Injera|🫓|tortilla
Doro wat|🍗|dish|doro wot
Misir wat|🫘|dish|lentil wot
Tibs|🥩|dish
Shiro|🫘|dish
Bobotie|🥘|dish
Bunny chow|🍞|plate
Chakalaka|🫘|side
Biltong|🥩|chips|droewors
Peri-peri chicken|🍗|wing|piri piri chicken, nandos
Moi moi|🫘|roll|moin moin
Puff-puff|🍩|roll|puff puff, bofrot
Chin chin|🍪|dried
Mandazi|🍩|roll
Sukuma wiki|🥬|side|collards and onions
Jerk chicken|🍗|wing|jerk
Curry goat|🐐|dish|curried goat
Oxtail stew|🍲|dish|oxtail
Rice and peas|🍚|grain|rice & peas
Ackee and saltfish|🐟|dish|ackee
Jamaican beef patty|🥟|roll|beef patty, patty
Roti wrap|🫓|wrap|caribbean roti, buss up shut
Doubles|🫓|roll
Callaloo|🥬|side
Festival dumpling|🍞|roll|festival, fried dumpling
Mofongo|🍌|side
Griot|🍖|meat|fried pork
Coco bread|🍞|roll
Pelau|🍚|dish
Sorrel drink|🧃|drinkCup|hibiscus drink, bissap
`,
  european: `
Fish and chips|🐟|plate
Bangers and mash|🌭|plate|sausage and mash
Shepherd's pie|🥧|dish|cottage pie
Full English breakfast|🍳|plate|fry up, full breakfast
Beans on toast|🫘|plate
Sausage roll|🥐|roll
Cornish pasty|🥟|roll|pasty
Scotch egg|🥚|roll
Yorkshire pudding|🍞|roll
Spaghetti carbonara|🍝|dish|carbonara
Penne alla vodka|🍝|dish|vodka pasta
Pesto pasta|🍝|dish
Ravioli|🍝|dish
Tortellini|🍝|dish
Risotto|🍚|dish|mushroom risotto
Chicken parmesan|🍗|dish|chicken parm, chicken parmigiana
Eggplant parmesan|🍆|dish|eggplant parm
Bruschetta|🍅|roll
Caprese salad|🍅|side|caprese
Paella|🥘|dish
Spanish omelette|🍳|slicePiece|tortilla espanola
Patatas bravas|🥔|side
Croquettes|🥟|nuggets|croquetas
Gazpacho|🍅|soup
Croque monsieur|🥪|sandwich|croque madame
Ratatouille|🍆|side
Coq au vin|🍗|dish
Beef bourguignon|🥩|dish|boeuf bourguignon
Schnitzel|🍖|meat|wiener schnitzel, chicken schnitzel
Spaetzle|🍝|side|spätzle
Goulash|🍲|soup|gulasch
Pierogi|🥟|dumpling|perogies, pierogies
Borscht|🍲|soup|borsch
Cabbage rolls|🥬|roll|golabki, sarma
Swedish meatballs|🍖|nuggets
Open sandwich|🥪|sandwich|smorrebrod
Cheese fondue|🫕|side|fondue
Raclette|🧀|plate
Pain au chocolat|🥐|pastry|chocolate croissant
Macarons|🍪|cookie|macaron
Tiramisu|🍰|slicePiece
Cannoli|🥐|pastry|cannolo
Panna cotta|🍮|yogurt
Crème brûlée|🍮|yogurt|creme brulee, custard
Apple strudel|🥧|slicePiece|strudel
`,
  sauces: `
Ketchup|🍅|sauce|catsup, tomato sauce packet
Mustard|🥫|sauce|yellow mustard, dijon
Mayonnaise|🥫|sauce|mayo
Light mayo|🥫|sauce|light mayonnaise
BBQ sauce|🍖|sauce|barbecue sauce
Hot sauce|🌶️|dash|tabasco, franks, cholula, valentina
Sriracha|🌶️|sauce
Soy sauce|🥫|sauce|shoyu, tamari
Teriyaki sauce|🥫|sauce
Ranch dressing|🥗|dressing|ranch
Caesar dressing|🥗|dressing
Italian dressing|🥗|dressing
Balsamic vinaigrette|🥗|dressing|vinaigrette
Blue cheese dressing|🥗|dressing
Thousand island dressing|🥗|dressing
Honey mustard|🍯|sauce
Salsa|🍅|dip|pico de gallo
Guacamole|🥑|dip|guac
Hummus|🫘|dip|houmous
Queso dip|🧀|dip|cheese dip, queso
Spinach artichoke dip|🥬|dip
French onion dip|🧅|dip
Marinara sauce|🍅|dip|tomato sauce, pasta sauce, pizza sauce
Alfredo sauce|🥫|dip
Pesto|🌿|sauce
Gravy|🥫|dip|brown gravy
Tartar sauce|🥫|sauce
Cocktail sauce|🍅|sauce
Tahini|🫘|sauce
Peanut sauce|🥜|sauce|satay sauce
Sweet chili sauce|🌶️|sauce
Hoisin sauce|🥫|sauce
Fish sauce|🐟|dash|nam pla
Oyster sauce|🦪|sauce
Chili crisp|🌶️|sauce|chili oil, lao gan ma
Buffalo sauce|🌶️|sauce|wing sauce
Cranberry sauce|🍒|sauce
Relish|🥒|sauce|pickle relish
Chimichurri|🌿|sauce
Aioli|🧄|sauce|garlic mayo
Croutons|🍞|seed
Bacon bits|🥓|seed
`,
  seasonings: `
Salt|🧂|spice|table salt, sea salt, kosher salt, pink salt
Black pepper|🧂|spice|pepper, ground pepper, peppercorns
Salt and pepper|🧂|spice|s and p, s&p
Garlic powder|🧄|spice|granulated garlic
Garlic salt|🧄|spice
Minced garlic|🧄|clove|jarred garlic, garlic paste, chopped garlic
Onion powder|🧅|spice
Paprika|🌶️|spice|sweet paprika
Smoked paprika|🌶️|spice|pimenton
Cayenne pepper|🌶️|spice|cayenne
Chili powder|🌶️|spice
Red pepper flakes|🌶️|spice|crushed red pepper, chili flakes
Gochugaru|🌶️|spice|korean chili flakes
Cumin|🧂|spice|ground cumin
Cinnamon|🧂|spice|ground cinnamon
Nutmeg|🧂|spice
Pumpkin pie spice|🎃|spice|pumpkin spice
Ground ginger|🫚|spice|ginger powder
Turmeric|🧂|spice
Oregano|🌿|spice|dried oregano
Italian seasoning|🌿|spice|italian herbs, herbes de provence, mixed herbs
Basil|🌿|herb|fresh basil, dried basil
Parsley|🌿|herb|fresh parsley
Cilantro|🌿|herb|coriander leaves, fresh coriander
Dill|🌿|herb
Rosemary|🌿|herb
Thyme|🌿|herb
Mint|🌿|herb|mint leaves
Chives|🌿|herb
Taco seasoning|🌮|spice|fajita seasoning
Cajun seasoning|🌶️|spice|creole seasoning, blackening seasoning
Jerk seasoning|🌶️|spice|jamaican jerk
Steak seasoning|🥩|spice|montreal steak seasoning, steak rub
Poultry seasoning|🍗|spice|chicken seasoning, sage
BBQ rub|🍖|spice|dry rub, barbecue rub
Ranch seasoning|🥗|spice|ranch powder
Everything bagel seasoning|🥯|spice|everything seasoning
Lemon pepper|🍋|spice|lemon pepper seasoning
Seasoned salt|🧂|spice|lawrys, season salt
Salt-free seasoning|🧂|spice|mrs dash, garlic and herb seasoning
Old Bay|🦀|spice|old bay seasoning, seafood seasoning
Adobo seasoning|🧂|spice|goya adobo, all purpose seasoning
Sazón|🧂|spice|sazon, goya sazon
Tajín|🌶️|spice|tajin, chili lime seasoning
Curry powder|🍛|spice
Garam masala|🍛|spice
Chaat masala|🍛|spice
Five-spice powder|🥢|spice|chinese five spice
Furikake|🍙|spice|rice seasoning
Za'atar|🌿|spice|zaatar, zatar
Sumac|🧂|spice
Berbere|🌶️|spice
MSG|🧂|spice|accent, ajinomoto, monosodium glutamate
Seasoning blend|🧂|spice|seasoning, spice mix, spices
Bouillon|🥣|cube|stock cube, bouillon cube, better than bouillon, chicken bouillon
Nutritional yeast|🧀|seed|nooch
Vanilla extract|🍦|dash|vanilla
Lemon juice|🍋|juice|squeeze of lemon, lemon squeeze
Lime juice|🍋|juice|squeeze of lime
Vinegar|🫗|oil|white vinegar, apple cider vinegar, rice vinegar, balsamic vinegar, red wine vinegar
Worcestershire sauce|🥫|dash|worcester sauce
Capers|🫒|seed
`,
  fats: `
Butter|🧈|butter
Plant butter|🧈|butter|margarine, vegan butter, i cant believe its not butter
Ghee|🧈|butter|clarified butter
Olive oil|🫒|oil|extra virgin olive oil
Vegetable oil|🫗|oil|canola oil, cooking oil, sunflower oil
Coconut oil|🥥|oil
Avocado oil|🥑|oil
Sesame oil|🫗|oil
Cooking spray|🫗|spray|pam
Sugar|🧂|sweetener|white sugar, granulated sugar
Brown sugar|🧂|sweetener
Honey|🍯|jam
Maple syrup|🍁|syrup
Pancake syrup|🍁|syrup|syrup, aunt jemima
Agave syrup|🍯|syrup|agave nectar
Sweetener packet|🧂|sweetener|splenda, stevia, equal, sweet n low
Jam|🍓|jam|jelly, preserves, marmalade
`,
  supplements: `
Whey protein powder|💪|protein|protein powder, whey, protein scoop
Plant protein powder|💪|protein|pea protein, vegan protein
Protein shake|🥤|rtd|fairlife, premier protein, core power, protein drink
Meal replacement shake|🥤|rtd|ensure, soylent, huel, slimfast
Protein bar|💪|bar|quest bar, rxbar, clif builders
Energy bar|💪|bar|clif bar
Energy gel|💪|packet|gu, gel
Creatine|💪|protein
Collagen peptides|💪|protein|collagen
Pre-workout|💪|protein|preworkout
Electrolyte mix|💧|packet|liquid iv, lmnt, nuun
Fiber supplement|💊|packet|metamucil, psyllium
Multivitamin|💊|pill|vitamins
Fish oil|💊|pill|omega 3
Vitamin D|💊|pill
Magnesium|💊|pill
Gummy vitamins|💊|gummy|vitamin gummies
`,
};

/** Makes a stable id fragment from a name: "PB&J sandwich" → "pb-j-sandwich". */
export function slugify(s) {
  return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function build() {
  const out = [];
  for (const cat of CATEGORIES) {
    const block = RAW[cat.id] || '';
    for (const line of block.split('\n')) {
      const t = line.trim();
      if (!t) continue;
      const [name, emoji, unitSet, aliases = ''] = t.split('|').map(s => s.trim());
      out.push({
        id: `${cat.id}.${slugify(name)}`,
        name, emoji, cat: cat.id, unitSet,
        units: UNIT_SETS[unitSet] || UNIT_SETS.generic,
        aliases: aliases ? aliases.split(',').map(a => a.trim()).filter(Boolean) : [],
      });
    }
  }
  return out;
}

/** Every built-in food, in category order. */
export const FOODS = build();

export const CATEGORY_BY_ID = Object.fromEntries(CATEGORIES.map(c => [c.id, c]));

/** Food emoji people can pick for their own foods. */
export const EMOJI_PALETTE = [
  '🍽️', '🍎', '🍏', '🍐', '🍊', '🍋', '🍌', '🍉', '🍇', '🍓', '🫐', '🍈', '🍒', '🍑', '🥭', '🍍', '🥥', '🥝',
  '🍅', '🍆', '🥑', '🫛', '🥦', '🥬', '🥒', '🌶️', '🫑', '🌽', '🥕', '🫒', '🧄', '🧅', '🥔', '🍠', '🫚', '🍄',
  '🥜', '🫘', '🌰', '🍞', '🥐', '🥖', '🫓', '🥨', '🥯', '🥞', '🧇', '🧀', '🍖', '🍗', '🥩', '🥓', '🍔', '🍟',
  '🍕', '🌭', '🥪', '🌮', '🌯', '🫔', '🥙', '🧆', '🥚', '🍳', '🥘', '🍲', '🫕', '🥣', '🥗', '🍿', '🧈', '🧂',
  '🥫', '🍱', '🍘', '🍙', '🍚', '🍛', '🍜', '🍝', '🍢', '🍣', '🍤', '🍥', '🥮', '🍡', '🥟', '🥠', '🥡', '🦀',
  '🦞', '🦐', '🦑', '🦪', '🐟', '🐙', '🍦', '🍧', '🍨', '🍩', '🍪', '🎂', '🍰', '🧁', '🥧', '🍫', '🍬', '🍭',
  '🍮', '🍯', '🥛', '☕', '🫖', '🍵', '🧃', '🥤', '🧋', '🧉', '🍶', '🍺', '🍷', '🍸', '🍹', '🥂', '🥃', '🍾',
  '💧', '🫧', '💊', '💪',
];
