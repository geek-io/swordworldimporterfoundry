/**
 * Facts that Core Rulebook I prints only as pictures, so they cannot be read from its text: the level badge of each
 * spell, the seven ready-made character sheets, and where an illustration sits on its page. Numbers and names only;
 * the wording of every entry is read from the user's own copy of the book.
 */

/** Spell names per magic school, one list for each level starting at 1. */
export const SPELL_LEVELS = {
  sorcerer: [["Energy Bolt", "Dull Weapon", "Light", "Lock", "Search of Irregularity"], ["Sense Magic", "Dispel Magic", "Nap", "Vitality", "Recall Memories"], ["Unlock", "Sense Enemy", "Paralyze", "Reaping Slash"], ["Familiar", "Marking", "Lightning"], ["Weapon Mastery", "Wall Walking", "Translate", "Blast"], ["Conceal Self", "Hard Lock", "Fireball", "Levitation"], ["Analyze Enchantment", "Apport", "Steal Mind", "Tongues"], ["Blink", "Energy Javelin", "Create Device", "Magician"], ["Erase Magic", "Telekinesis", "Blade Barrier", "Absorb Magic"], ["See-Through", "Seal Enchantment", "Flight", "Blizzard"], ["Thunder Bolt", "Slow", "Familiar II"], ["Shining Spot", "Shock", "Become Dragon"], ["Desultory", "Teleport", "Lightning Bind"], ["Dimension Gate", "Dimension Sword", "Magic Reflection"], ["Save The World", "Perfect Cancellation", "Meteor Strike"]],
  conjurer: [["Enchant Weapon", "Spark", "Dark Mist", "Protection", "Scales", "Bone Gathering", "Hole Shooting", "Reproduce Memorabilia"], ["Earth Heal", "Counter Magic", "Command Doll", "Fanaticism", "Snowman"], ["Fire Weapon", "Raging Earth", "Create Undead", "Create Golem", "Grow Eyebrows", "Frost Field I"], ["Disguise", "Doll Sight", "Forbid Magic", "Poison Cloud"], ["Earth Shield", "Intense Control", "Spell Enhance", "Element Swap"], ["Counter Sense", "Stun Cloud", "Mana Absorb", "Remote Doll"], ["Double Indicate", "Drain Touch", "Resurrection", "Shivering Resonance"], ["Icicle Weapon", "Acid Cloud", "Illusion", "Cremation"], ["Cursed Doll", "Bind Operation", "Protection II", "Possession", "Frost Field II"], ["Command", "Scape Doll", "Physical Gimmick", "Petri-Cloud"], ["Earth Heal II", "Sneak", "Haste"], ["Change Position", "Sonic Weapon", "Mana Seal", "Freezing Zone"], ["Raging Earth II", "Wraith Form"], ["Copy Doll", "Steal Memory"], ["Quick Resurrection", "Death Cloud", "Revenant Curse"]],
  priest: [["Sanity", "Banish", "Field Protection", "Fear", "Worship"], ["Awaken", "Cure Wounds", "Detect Faith", "Search Barbarous", "Sunlight", "Penetrate", "Nightwalker", "Retry", "Counter Daemon", "Star Guide", "Wind Circulation", "Confusion", "Signature Torch", "Detect True Coin", "Forest Path", "Redirect Wounds", "Dexterous Fingers", "Machina Greaves", "Far Command", "Clean Clothes", "Grease", "Long Strider", "War Cry", "Wave Riding", "Hide in a Shadow", "Mana Sink", "Accurate Hits", "Technical Trap", "Weather Forecast", "Change Fraud", "Divide Holy Symbol", "Detect Heroism"], ["Cure Blindness", "Cure Poison", "Field Resistance", "Force"], ["Sacred Weapon", "Sacred Shield", "Affirmation Of Faith", "Mind Sending", "Ray", "Weak Point", "Blindness", "Appraisal", "Sacred Aura", "Disclose Daemons", "Cold Rain", "Vice Weapon", "Vice Shield", "Charm", "Heat Weapon", "Fair Price", "Binding Thorn", "Revenge Force", "Delicious Satisfaction", "Machina Armor", "Pigeon Form", "Resistant Clothes", "Drive Away", "Hidden Stranger", "Frenzy", "Deep Block", "Vampiric Weapon", "Deafness", "Completed Trap", "Fall Lightning", "Hide Value", "Counselling"], ["Cure Disease", "Cure Heart", "Transfer Mana", "Holy Light"], ["Bless", "Holy Cradle", "Remove Curse"], ["Cure Stone", "Quest", "Battle Hymn", "Peace", "Savage Discord", "Burning Soul", "Guard Trading", "Inspiration", "Shatter Symbol", "Quick Giving", "Flash Shield", "Trail Guide", "Hide in Nature", "Distress Reading", "Enticing Aroma", "Machina Wings", "Mental Healing", "Mother Cloak", "Three Storms", "Blast the Wall", "Air Walk", "Berserk", "Water Hammer", "Sunshade", "Summon Aetherbeast", "Discriminate", "Goof Adventurer", "Presage Disaster", "Gain Trust", "Fine Weather", "Perfect Instruction"], ["Exorcism", "Fist of God", "Field Protection II"], ["Force Explosion", "Preservation", "Holy Blessing"], ["Cure Injury", "Refresh", "Revelation", "Jealousy", "Flame Burst", "Lucky Coin", "Precognition", "Crescent Shine", "Divine Hand", "Sacred Jail", "Reboot", "Harvest Field", "Treat Pain", "Adiposity", "Machina Hammer", "Contact Portal", "Sacred Bandage", "Storm Friend", "Go the Way", "Detect Enemy", "Troops of Ignis", "Water Binding", "Spirit Domination", "Summon Insects", "Blood Bath", "Revenge Trigger", "Confusing Fog", "Money Distraction", "Daybreak", "Fatal Torch"], ["Bless II", "Holy Light II", "Surrender", "Resignation"], ["Escape", "Rescue", "Sacred Field", "Vice Field"], ["Oracle", "Cure Mortality", "Erase Soulscar", "Grace Of Lumiere", "Panic", "Offensive Fire", "Life Insurance", "Completion", "Wishing Star", "Hyper Acceleration", "Daemon Buster", "Rescue from Shallow Abyss", "Holy Tree", "Scapegoat", "Cornucopia", "Machina Cannon", "Flexible Command", "Sterile Tent", "Cyclone", "Control Train", "Emergency Arrival", "Fatal Explosion", "Water Bridge", "Ultimate Being", "Call Daemon", "Dominating Might", "Critical Preparation", "Phantom Flood", "Fake Gamel", "Evangel", "Promise Circle", "Instant Soulscar", "Hero's Journey"], ["Holy War", "Purify Soul", "Reincarnation"], ["Call God", "Restoration"]],
  druid: [["Wing Flyer", "Wolf's Bite", "Canine Perception", "Surrounding Attackers", "Totem Dance"], ["Water Dweller", "Natural Power", "Bad Steam", "Pigeon Mail", "Sunny Healing"], ["Nature Master", "Sharp Attacker", "Anaconda Constrictor", "Thorn Bash"], ["Big Defender/Dinos", "Multiple Actor/Giant Crab", "Freezing Breath", "Poison Spread", "Plant Heaven"], ["Sharp Eye/Tiger", "Stubborn Survivor", "Rare Runner", "Reproducer/Bloody Petal"], ["Fire Protector", "Crimson Fang", "Pack Camouflage", "Petrovenom", "Run Interference"], ["Sharp Eye/Giant Eagle", "Fossil Absorber", "Kong Smash", "Peaceful Nature"], ["Cold Protector", "Big Defender/Sea Serpent", "Eagle Vision", "Multiple Actor/Crash Bear", "Counter Thorns"], ["Wing Flyer II", "Noisy Disturbance", "Boar Rush", "Light Trapper", "Tentacle Coverage"], ["Reproducer/Living Tree", "Chilling Breath", "Plant Regrowth", "Marsavra Smash"], ["Big Defender/Hydra", "Poisonous Attacker", "Hallucinogenic Spores", "Hollow Tree Gate"], ["Mind Protector", "Exhaustive Sucking", "Cryo Bolt", "Natural Power II", "Join Nature"], ["Plants Gift", "Nature's Reprisal", "Beam Strike", "Lunar Attack"], ["Big Defender/Roc", "Suppressing Gaze", "Violent Storm", "Big Flight"], ["Purification Wave", "Double Stomp", "Natural Haven", "Blaze Shower"]],
  daemon: [["Search Daemon", "Daemon's Arm", "Blood Branded", "Dressup Demon", "Visualize Smells"], ["Daemon's Dodge", "Avenger", "Daemons Sense", "Daemons Potential"], ["Re-Command", "Venom Breath", "Barrier Circle"], ["Another's Knowledge", "Evil Contract", "Daemon's Tail"], ["Astral Burn", "Evil Silhouette", "Blood Mist"], ["Soul Eater", "Daemonic Skin", "Mighty Daemon"], ["Dark Soul", "Daemons Scream", "Splinter"], ["Daemons Tax", "Unsummon Gate", "Blood Marker"], ["Anti-Magic Barrier", "Venom Espada", "Daemon's Seed"], ["Atrophy", "Daemon's Hand", "Daemon's Flight"], ["Deficiency", "Leap to Gate", "Daemon's Blade"], ["Imitating Shadow", "Shield Circle", "Daemon Swap"], ["Daemons Spread", "Soul Drain", "Daemons Snap"], ["Burst Gate", "Fake Memory", "Worthless Magic"], ["Soul Sacrifice", "Daemon's Legion", "Lethal Dimension"]],
  magitech: [["Solid Bullet", "Targeting Sight", "Flashlight", "Mana Search", "Signal Bullet", "Sound Bomb", "Health Monitor"], ["Explorer Aid", "Critical Bullet", "Healing Bullet", "Knocker Bomb", "Sound Recorder", "Shadow Body", "Diorama Display"], ["Element Bullet", "Effect Weapon", "Jump Boots", "Shock Bomb", "Tear Gas Bullet", "Glue Bomb"], ["Analyze", "Quick Loader", "Automobile", "Smoke Bomb", "Auto Guard"], ["Shotgun Bullet", "Grenade", "Wire Anchor", "Unchained Bomb", "Life Signal"], ["Burst Shot", "Create Weapon", "Set Disguise", "Resist Bomb", "Weakness"], ["Timer Clock", "Automobile II", "Telescope", "Life Sensor", "Stun Bullet"], ["Glider Cloak", "Pile Shooter", "Airtight Armor", "Flash Bomb", "Mana Camera"], ["Hybrid", "Laser Bullet", "Telegraph", "Mana Dictionary", "Medical Kit"], ["Treat Bullet", "Homing Laser", "Holography", "Mind Bomb", "Manapoly"], ["Skybike", "Sniper Range", "Panacea Light", "Prism Effect"], ["Auto Guard II", "Cannon Bullet", "Sphere Shed", "Chaff Grenade"], ["Double Up", "Shower of Healing Bullets", "Effect Protector", "Return"], ["Minimum Leap", "Machine Repair", "Mana House"], ["Photonic Barrier", "Genocide Bullet", "Supernova Bomb", "Skyship"]],
  wizard: [["Balance Weapon", "Wizard Sign", "Minor Illusion"], ["Lock On", "Tough Power", "Bad Vibes"], ["Replace Sound", "Instant Undead", "Instant Golem", "Remote Key"], ["Toxic Breeze", "Floating Eye"], ["Mana Convergence", "Defense Master"], ["Sleep Cloud", "Hold Portal"], ["Teleoperate Doll", "Draw Out"], ["Thermal Illusion", "Life Delivery"], ["Three Shot Lightning", "Tactile Illusion"], ["Multitarget", "Protection III"], ["Delude Enchantment", "Balance Time"], ["Geas", "Free Flight"], ["Death Ray"], ["Mana Integration"], ["Overblow"]],
  fairy: [["Fairy Wish", "Snare", "Purification", "Tinder", "Wind Voice", "Healing Water", "Calm", "Chaos Shot", "Melting Syrup", "Unburned Tongue", "Air Intake"], ["Summon Fairy", "Stone Guard", "Water Screen", "Fire Bolt", "Wind Guard", "Whisper Heal", "Distraction", "Chaos Blast", "Flame Guard"], ["Handle Fairy", "Earth Hammer", "Ice Bolt", "Flare", "Windcutter", "Basic Healing", "Stun", "Chaos Bomb", "Recall Dream"], ["Summon Fairy II", "Pebble Shot", "Seabed Walk", "Heat Metal", "Hovering", "Virtual Toughness", "Panic Run", "Chaos Smash", "Heat Hammer"], ["Fairy Support", "Entrapment", "Hard Water", "Flame Arrow", "Silent Move", "Nursing", "Mind Blank", "Chaos Explosion"], ["Summon Fairy III", "Stone Blast", "Mist Hide", "Fire Blast", "Secret Voice", "Advanced Healing", "Brave Heart"], ["Fairy Wish II", "Great Snare", "Chill Rain", "Incineration", "Shoot Arrow", "Life Support", "Mind Link", "Explosive Boil"], ["Summon Fairy IV", "Stone Wall", "Sink", "Flame Coat", "Missile Protection", "Extended Healing", "Shocking Wave"], ["Mitigate Fairy", "Gold Bridge", "Ice Wall", "Fire Wall", "Sound Pocket", "Vital Force", "Insanity"], ["Summon Fairy V", "Tunnel", "Ice Coffin", "Firestorm", "Air Walking", "Rich Heal", "Masking", "Flame Pass"], ["Avoid Fairy", "Ring Protection", "Water Edge", "Fire Javelin", "Down Burst", "Restore Health", "Evil Dream"], ["Summon Fairy VI", "Crack", "Current", "Fire Break", "Invisibility", "Total Sanity", "Windstorm"], ["Neutralize", "Giant Kick", "Ice Storm", "Flame Geyser", "Whirlwind", "Virtual Toughness II", "Forget", "Hot Sludge"], ["Summon Fairy VII", "Great Capture", "Freeze", "Fire Mauler", "Twister", "Regeneration", "Mindread"], ["Fairy Lord", "Earthquake", "Maelstrom", "Fireport", "Tornado", "Ultimate Healing", "Mind Crush"]],
};

const lang = (...l) => l.map(([name, m = "TR"]) => ({ name, talk: m.includes("T"), read: m.includes("R") }));
const cls = (o) => Object.entries(o).map(([name, level]) => ({ name, level }));
const abil = (dex, agi, str, vit, int, mnd) => ({ dex, agi, str, vit, int, mnd });
const COMMON = ["Trade Common"];

/** Ready-made characters by the title printed on their picture page. */
export const SAMPLES = {
  "human warrior": { name: "Human Warrior", race: "Human", abilities: abil(18, 13, 17, 14, 13, 10), classes: cls({ Fighter: 2, Scout: 1, Ranger: 1 }), languages: lang(COMMON, ["Regional (Burlight)"]), feats: ["Power Strike I"], hp: 20, mp: 10, money: 40, equipment: ["Bastard Sword (1H)", "Bastard Sword (2H)", "Hard Leather"], inventory: ["Scout's Tools", { name: "Lifegrass", qty: 2 }] },
  "elf priest swordmaster": { name: "Elf Priest Swordmaster", race: "Elf", god: "Lyphos", abilities: abil(18, 19, 9, 11, 20, 15), classes: cls({ Priest: 2, Fencer: 1, Sage: 1 }), languages: lang(COMMON, ["Elven"], ["Barbaric", "T"]), feats: ["Metamagic/Targets"], hp: 17, mp: 21, money: 345, equipment: ["Short Sword", "Cloth Armor", "Buckler"], inventory: ["Holy Symbol", "Mako Stone (5 pts.)"] },
  "dwarf paladin": { name: "Dwarf Paladin", race: "Dwarf", god: "Eve", abilities: abil(19, 8, 15, 17, 10, 18), classes: cls({ Priest: 2, Fighter: 1 }), languages: lang(COMMON, ["Dwarven"]), feats: ["Cover I"], hp: 23, mp: 24, money: 50, equipment: ["Heavy Mace (1H)", "Heavy Mace (2H)", "Splint Armor", "Round Shield"], inventory: ["Holy Symbol"] },
  "tabbit magician": { name: "Tabbit Magician", race: "Tabbit", abilities: abil(6, 7, 11, 13, 24, 19), classes: cls({ Sorcerer: 2, Conjurer: 1 }), languages: lang(COMMON, ["Ancient Celestial", "R"], ["Arcana"]), feats: ["Targeting"], hp: 19, mp: 28, money: 210, equipment: ["Quarterstaff", "Soft Leather"], inventory: ["Awake Potion", "Mako Stone (5 pts.)"] },
  "runefolk gunner": { name: "Runefolk Gunner", race: "Runefolk", abilities: abil(19, 15, 13, 16, 15, 8), classes: cls({ Artificer: 2, Marksman: 1, Sage: 1 }), languages: lang(COMMON, ["Magitech"], ["Barbaric", "T"]), feats: ["Targeting"], hp: 22, mp: 14, money: 15, equipment: ["Toradar", "Cloth Armor"], inventory: ["Magisphere (Small)", "Gun Belt", "Bullet (12)"] },
  "nightmare magic warrior": { name: "Nightmare Magic Warrior", race: "Nightmare", abilities: abil(13, 15, 18, 21, 17, 12), classes: cls({ Fighter: 2, Conjurer: 1 }), languages: lang(COMMON, ["Elven"], ["Arcana"]), feats: ["Mana Strike"], hp: 27, mp: 15, money: 70, equipment: ["Great Axe", "Splint Armor"], inventory: [] },
  "lykant boxer": { name: "Lykant Boxer", race: "Lykant", abilities: abil(16, 21, 14, 11, 17, 10), classes: cls({ Grappler: 2, Scout: 1, Sage: 1 }), languages: lang(COMMON, ["Lycant"], ["Magitech", "R"]), feats: ["Armor Proficiency A/Nonmetallic Armor", "Chain Attack"], hp: 17, mp: 10, money: 50, equipment: ["Cestus", "Spiked Boots", "Throw", "Aramid Coat"], inventory: ["Scout's Tools"] },
};

/**
 * Illustrations whose caption is part of the picture, by book. A book is told by its number of pages. Entry name ->
 * [page, x, y, x2, y2] in points, one figure each.
 */
export const PICTURES = {
  445: {   // Core Rulebook I
    "flamberge": [272, 61, 277, 259, 469],
    "hand axe": [272, 183, 354, 361, 525],
    "ahlspiess": [274, 61, 404, 318, 564],
    "heavy mace": [276, 59, 417, 245, 572],
    "warhammer": [277, 115, 391, 323, 583],
    "iron boxers": [278, 86, 396, 277, 562],
    "matchlock": [285, 97, 367, 345, 502],
    "splint armor": [288, 35, 328, 216, 493],
    "kite shield": [288, 213, 292, 337, 480],
    "mako stone": [293, 100, 398, 283, 564],
    "daemon s blood plate": [299, 121, 343, 331, 512],
    "arrow hoodling": [396, 108, 309, 227, 507],
    "dagger hoodling": [396, 225, 309, 359, 507],
    "goblin": [398, 50, 345, 205, 523],
    "kobold": [398, 204, 316, 361, 493],
    "hugl": [399, 76, 337, 234, 485],
    "giant gadfly": [399, 192, 410, 345, 566],
    "bolg": [402, 103, 354, 334, 569],
    "dinos": [407, 141, 329, 361, 543],
    "dancing thorn": [415, 175, 374, 376, 566],
    "zerlay": [424, 72, 340, 327, 574],
    "dorn": [425, 170, 417, 370, 577],
    "erbirea": [427, 114, 383, 307, 575],
    "nazrak": [428, 81, 331, 340, 537],
  },
  181: {   // Epic Treasury
    "adventurer set": [64, 211, 577, 562, 758],
    "astral guard": [74, 147, 614, 241, 793],
    "glorious": [74, 240, 615, 328, 784],
    "imperial": [74, 325, 614, 449, 784],
    "dragon scale": [112, 124, 549, 256, 718],
    "full metal armor": [112, 260, 549, 381, 708],
    "mithril shield": [112, 381, 551, 472, 700],
    "lifegrass": [116, 139, 632, 283, 723],
    "healing potion": [116, 283, 632, 373, 715],
    "mako stone": [116, 192, 715, 290, 770],
    "portable shrine": [124, 64, 481, 298, 790],
    "repeater crossbow": [124, 316, 500, 537, 712],
    "berserker s sword": [126, 109, 512, 212, 795],
    "dinojaw": [126, 351, 512, 464, 795],
    "surveyor s wand": [127, 147, 582, 256, 811],
    "mimore s cloth armor": [127, 271, 582, 467, 767],
    "magitorch": [130, 165, 630, 280, 808],
    "secret sealing wax": [130, 340, 642, 455, 799],
    "legendary horse": [172, 316, 503, 588, 787],
    "plain centipede": [173, 14, 491, 312, 727],
    "sky whale": [174, 32, 474, 312, 734],
    "lesser dragon": [175, 93, 468, 455, 770],
    "floating board": [177, 238, 492, 533, 794],
    "kalkinos": [179, 93, 456, 485, 776],
  },
  244: {   // Monstrous Lore
    "rigogan": [33, 302, 545, 570, 790],
    "mahatiga": [42, 310, 540, 562, 722],
    "zalbard": [44, 308, 566, 588, 757],
    "ezerve": [45, 38, 513, 304, 782],
    "melbiz": [50, 310, 582, 452, 772],
    "imp": [50, 440, 558, 535, 686],
    "gargoyle": [62, 355, 522, 550, 778],
    "chimera": [65, 102, 466, 482, 776],
    "bone knight": [69, 298, 510, 558, 762],
    "specter": [70, 300, 500, 562, 744],
    "arrow hoodling": [73, 310, 546, 427, 745],
    "dagger hoodling": [73, 414, 552, 545, 763],
    "bolg": [75, 308, 540, 556, 778],
    "goblin shaman": [78, 300, 500, 484, 775],
    "goblin": [79, 303, 492, 552, 762],
    "quepala ula": [81, 305, 522, 554, 815],
    "lizardman mariner": [85, 300, 560, 560, 705],
    "lizardman": [85, 258, 560, 562, 758],
    "drake": [91, 120, 580, 432, 805],
    "arakcruder": [97, 296, 525, 560, 738],
    "ogre warlord": [98, 300, 490, 545, 732],
    "ogre berserker": [98, 225, 530, 372, 722],
    "basilisk": [101, 50, 548, 357, 752],
    "onyx basilisk": [101, 50, 548, 357, 752],
    "murcielago": [104, 440, 440, 595, 768],
    "vampire tetrahedron": [104, 345, 532, 468, 768],
    "giant gadfly": [107, 300, 505, 480, 700],
    "dark sweeper": [111, 300, 540, 550, 765],
    "plain centipede": [113, 275, 555, 545, 790],
    "sea serpent": [116, 135, 498, 389, 794, true],
    "hydra": [121, 15, 535, 315, 800],
    "megaloceros": [122, 55, 560, 300, 808],
    "bloody petal": [127, 30, 520, 382, 765],
    "daemonwood": [131, 290, 470, 570, 748],
    "daemonwood branch": [131, 320, 575, 490, 750],
    "entlet": [132, 300, 130, 592, 500],
    "skeleton": [132, 370, 532, 562, 742],
    "ghoul": [132, 303, 580, 500, 752],
    "bone hound": [137, 295, 462, 555, 725],
    "dullahan": [138, 295, 515, 580, 742],
    "dragon zombie": [147, 270, 555, 570, 806],
    "ghast knight": [148, 258, 535, 435, 780],
    "ghast": [148, 418, 582, 540, 788],
    "scarlet stamp": [153, 335, 545, 540, 752],
    "buckbaird": [157, 150, 575, 285, 772],
    "trap mixer": [160, 300, 565, 535, 782],
    "barba": [161, 325, 510, 532, 752],
    "dorn": [163, 300, 108, 560, 322],
    "eltrias": [163, 295, 382, 570, 752],
    "zerlay": [164, 300, 482, 530, 735],
    "dragon fortress": [172, 175, 485, 560, 756],
    "colossus pawn": [173, 215, 485, 560, 785],
    "varg": [179, 30, 515, 280, 772],
    "draconet": [181, 38, 598, 302, 772],
    "cait sith": [186, 308, 318, 495, 712],
    "peri": [189, 300, 515, 552, 795],
    "caron": [191, 392, 528, 602, 730],
    "nymph": [191, 295, 560, 500, 768],
    "fylgja": [192, 362, 532, 522, 792],
    "amalthea": [194, 330, 570, 450, 815],
    "erbirea": [201, 295, 538, 555, 778],
    "grunel": [205, 278, 520, 545, 745],
    "ragnakang": [207, 300, 607, 555, 815],
    "sallytegane": [211, 295, 572, 560, 742],
    "barusa biyone": [215, 290, 398, 570, 680],
    "scarred": [223, 350, 466, 512, 780],
    "oak golem": [225, 146, 484, 300, 745],
    "loam puppet": [225, 299, 500, 492, 744],
    "stone servant": [229, 150, 562, 283, 795],
    "iron golem": [229, 274, 484, 470, 795],
    "carbide claws": [236, 40, 540, 308, 790],
    "nazrak": [236, 306, 489, 568, 693],
  },
};

/** Names of stat blocks that are misprinted or cut short in a book, by its number of pages. The right ones are in its index. */
export const MISPRINTS = {
  244: { c: "Hibrayzan", "Onyx Basilisk (Monst. Form)": "Onyx Basilisk (Monstrous Form)" },   // Monstrous Lore
};

/** Words in a monster's name that tell its kind, for books that print stat blocks without a chapter heading. */
export const MONSTER_WORDS = {
  Barbarous: "androscorpion arakcruder arbor areigo assassinator assaulter basilisk bolg captain caster commander diablo drake executor fomor garuda glasell goblin gremlin grendel hecatoncheires highlander hog hoodling hook hugl impaler kobold lieutenant lizardman loreley merman minotaur murcielago ogre onyx predator quepa quepala'marga'ula quepala'ula quepala'ula'ula ripper saber sabinga sahagin scissorscorpion shaman succubus suppressor talos tannoz troll tusk veteran walker warlord werewolf yaga zeanemo",
  Animal: "anaconda angler ant bear beetle boar brafotes calvert centipede chrysalis crab crimson crocodile desert dinos dolphin dondowles dowles gadfly grey grizzly hammerhead helm hydra liger lizard lunoicos lynx maggot mammoth marsavra mordondowles panther petroviper rattlesnake regilex rhino roc rushpecker sabertooth sandworm serpent spillbug sweeper tiger wolf",
  Plant: "balloon belladonna daemonwood dracaena entlet fluffball fungal jadonsō lotus meria mistletoe petal plum pod sapling thorn tree yggdrasil",
  Undead: "adapsia banshee bloodling corpse dedarium dullahan ghoul lanternhead mummy phantom revenant skeleton skull specter undead warring wight wraith zombie",
  MagicCreature: "oak buckbaird carbide chest culvert dresser exoskeleton familiar gargoyle ghast goldface golem gramophone homunculus junkwalker mithril noah phosphor servant slime sphere stone table tooth",
  Machine: "barba burrdorn cannon dimateravia dorn fortress gishar gur kagner kalkinos lang manabike maris railway sawdi shooshu skybike skyship szerlay vox zerlay",
  Human: "assassin bandit battle conjurer cultist expert gazer heretic leader mercenary mounted scholar shielded skilled sniper swordsman trooper warrior",
  Eidolon: "bayard amphisbaena calmo cerberus chimera deela draconet dragon glidewing griffon gurangatch harpy hellhound kujata manticore melusine pegasus python sphinx thunderbird tilgris unicorn varg wyrm wyvern",
  Daemon: "abyssfiend adroda aetherbeast agare argagis cerberus doppelganger doubleburg endertuz erbirea ezerve geldam godbell imp jinune kekkubak lunzemase mahatiga melbiz movkira nazrak nuzumal ragnakang sallytegane shabalay sihalus vangiga zalbard",
  Fairie: "ainsel amalthea bannik cait caron direach dryad efreet gnome muryans nymph peri puck salamander sith skadi sprite sylph titan undine wisp",
};
