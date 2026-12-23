export const HOME = 'https://amogh-code.github.io/';

// Real shares from published counts, for people who have no record of their own to start from.
export const BASE_RATES = [
  { n: 80, text: 'New US businesses still open after 1 year', src: 'US Bureau of Labor Statistics, opened 2013', url: 'https://www.bls.gov/opub/ted/2024/34-7-percent-of-business-establishments-born-in-2013-were-still-operating-in-2023.htm' },
  { n: 51, text: 'New US businesses still open after 5 years', src: 'US Bureau of Labor Statistics, opened 2013', url: 'https://www.bls.gov/opub/ted/2024/34-7-percent-of-business-establishments-born-in-2013-were-still-operating-in-2023.htm' },
  { n: 35, text: 'New US businesses still open after 10 years', src: 'US Bureau of Labor Statistics, opened 2013', url: 'https://www.bls.gov/opub/ted/2024/34-7-percent-of-business-establishments-born-in-2013-were-still-operating-in-2023.htm' },
  { n: 30, text: 'Students who finished their thesis by the date they predicted', src: 'Buehler, Griffin and Ross, 1994', url: 'https://bear.warrington.ufl.edu/brenner/mar7588/Papers/buehler-et-al-1994.pdf' },
  { n: 9, text: 'Large projects that finish on budget and on time', src: 'Flyvbjerg and Gardner, 2023', url: 'https://www.independent.org/tir/2023-fall/how-big-things-get-done/' },
  { n: 7, text: 'Individual traders in India’s equity futures and options who did not lose money, 2021 to 2024', src: 'SEBI, 2024', url: 'https://www.sebi.gov.in/media-and-notifications/press-releases/sep-2024/updated-sebi-study-reveals-93-of-individual-traders-incurred-losses-in-equity-fando-between-fy22-and-fy24-aggregate-losses-exceed-1-8-lakh-crores-over-three-years_86906.html' },
  { n: 3, text: 'Day traders in Brazil who kept at it for 300 days and did not lose money', src: 'Chague, De-Losso and Giovannetti, 2020', url: 'https://ideas.repec.org/p/fgv/eesptd/525.html' },
];

export const RESEARCH = [
  { for: 'Loss aversion', text: 'Pooling 607 estimates from 150 articles, a loss weighs about 1.96 times as much as an equal gain. That is why the check treats 2 as ordinary and asks questions above it.', src: 'Brown, Imai, Vieider and Camerer, 2024', url: 'https://www.aeaweb.org/doi/10.1257/jel.20221698' },
  { for: 'Planning fallacy', text: 'Students expected to finish their thesis in 34 days and took 56. Only about 30% met their own date. This is why you are asked about other people as well as yourself.', src: 'Buehler, Griffin and Ross, 1994', url: 'https://en.wikipedia.org/wiki/Planning_fallacy' },
  { for: 'Status quo bias', text: 'Two preregistered experiments found it in three of four scenarios. The effect is real but not universal, so staying put is only flagged when your own swap answer supports it.', src: 'Xiao and colleagues, 2021', url: 'https://doi.org/10.15626/mp.2020.2470' },
  { for: 'Cautious about change', text: 'People who let a coin settle a big life choice were happier six months later if the coin told them to make the change.', src: 'Levitt, 2021', url: 'https://www.nber.org/papers/w22487' },
  { for: 'Sunk cost', text: 'A 2023 replication with 821 people found the effect for both money and time, with the money effect smaller than first reported.', src: 'Petrov and colleagues, 2023', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12372683/' },
  { for: 'Affect heuristic', text: 'The finding that people rate liked things as both more useful and less risky was replicated. It can depend on mood, so it only ever counts as “worth a look” here.', src: 'Efendić and colleagues, 2021', url: 'https://cris.maastrichtuniversity.nl/en/publications/risky-therefore-not-beneficial-replication-and-extension-of-finuc/' },
  { for: 'Overconfidence', text: 'When people give a range they are “X% sure” of, the truth lands inside it far less often than X%.', src: 'Soll and Klayman, 2004', url: 'https://scholars.duke.edu/publication/799402' },
  { for: 'Advising a friend', text: 'Across three experiments with 693 people, participants reasoned more wisely about other people’s problems than about their own.', src: 'Grossmann and Kross, 2014', url: 'https://pubmed.ncbi.nlm.nih.gov/24916084/' },
  { for: 'Outcome bias', text: 'With 692 people, identical decisions were rated better when they happened to turn out well. That is why the quality of your decision is fixed before you know the result.', src: 'Replication of Baron and Hershey, 2023', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12372742/' },
  { for: 'Premortem', text: 'Imagining that something has already failed produced about 30% more reasons in a 1989 study. It counted reasons and did not test whether they were correct, and later evidence is thin.', src: 'Review of the premortem evidence, Jason Collins', url: 'https://corporate.jcx.au/premortem' },
];

const o = (id, name, source, outcomes) => ({ id, name, source, outcomes: outcomes.map(([label, p, v], i) => ({ id: id + i, label, p, v })) });
export const EXAMPLES = [
  {
    key: 'startup', title: 'Quit my job for the startup?', blurb: 'A hopeful plan with more moving parts than it admits.',
    d: {
      title: 'Quit my job for the startup?', unit: 'points', reversible: 'costly', lean: 'go', usual: 'stay', sure: 85,
      options: [
        o('go', 'Go full time', 'feel', [['It takes off', 45, 90], ['It limps along', 25, -10], ['It folds within a year', 30, -55]]),
        o('stay', 'Stay in the job', 'informed', [['Steady, a bit bored', 75, 12], ['Promoted', 15, 35], ['Laid off anyway', 10, -35]]),
        o('nights', 'Build it on evenings', 'feel', [['Enough traction to jump later', 30, 65], ['Fizzles out, no harm done', 50, 0], ['Burnt out', 20, -40]]),
      ],
      answers: {
        'outside:go': 15, 'outsideHow:go': 'heard',
        'steps:go': [{ t: 'Ten paying customers by June', p: 60 }, { t: 'My co-founder stays', p: 80 }, { t: 'We raise a small round', p: 40 }],
        'recover:go': 'slow', 'invested:go': 'some', 'fresh:go': 'yes',
        'factsFor:go': 6, 'factsAgainst:go': 1, 'mind:go': 'no',
        friend: 'nights', soon: 'go', later: 'go', vanish: 'listed', 'pusher:go': 'gains', clock: 'me', state: 'excited',
      },
    },
  },
  {
    key: 'shares', title: 'Hold the shares that are down 40%?', blurb: 'What was paid is pulling harder than what happens next.',
    d: {
      title: 'Hold the shares that are down 40%?', unit: 'money', currency: '₹', reversible: 'easy', lean: 'hold', usual: 'hold', sure: 75,
      options: [
        o('hold', 'Hold and wait', 'feel', [['Back to what I paid', 20, 80000], ['Goes sideways', 45, 0], ['Falls further', 35, -50000]]),
        o('sell', 'Move it to an index fund', 'counted', [['Ordinary year', 60, 13000], ['Great year', 20, 28000], ['Bad year', 20, -18000]]),
      ],
      answers: {
        'outside:hold': 20, 'outsideHow:hold': 'guess', 'invested:hold': 'lot', 'fresh:hold': 'no', 'swap:sell': 'no',
        'recover:hold': 'yes', friend: 'sell', soon: 'hold', later: 'sell', vanish: 'nothing', 'pusher:hold': 'none', clock: 'none', state: 'anxious',
        'factsFor:hold': 2, 'factsAgainst:hold': 2, 'mind:hold': 'no',
      },
    },
  },
  {
    key: 'city', title: 'Take the job in another city?', blurb: 'The numbers say go. The gut says stay. The gap has a size.',
    d: {
      title: 'Take the job in another city?', unit: 'points', reversible: 'costly', lean: 'here', usual: 'here', sure: 70,
      options: [
        o('here', 'Stay here', 'feel', [['Life carries on', 100, 5]]),
        o('move', 'Take the job', 'informed', [['Good job, new friends', 50, 60], ['Good job, lonely year', 35, -5], ['Back home in a year', 15, -45]]),
      ],
      answers: { 'swap:move': 'no', 'invested:here': 'some', 'fresh:here': 'unsure', friend: 'move', soon: 'here', later: 'move', vanish: 'nothing', 'pusher:here': 'none', clock: 'event', state: 'calm', 'factsFor:here': 3, 'factsAgainst:here': 2, 'mind:here': 'yes', 'outside:move': 60, 'outsideHow:move': 'heard' },
    },
  },
];

// [question, right answer, wrong answer, note]
export const QUIZ = [
  ['Which is farther north?', 'Rome', 'New York City', 'Rome is near 42° north, New York just under 41°.'],
  ['Which country is larger?', 'Brazil', 'Australia', 'About 8.5 against 7.7 million square km.'],
  ['Which river is longer?', 'Ganges', 'Rhine', 'Roughly 2,500 km against 1,230 km.'],
  ['Which is older?', 'Teaching at Oxford', 'The Aztec city of Tenochtitlan', 'Teaching at Oxford dates from 1096, Tenochtitlan from 1325.'],
  ['Cleopatra lived closer in time to which event?', 'The first Moon landing', 'The building of the Great Pyramid', 'About 2,000 years before one, 2,500 after the other.'],
  ['Which planet has more mass?', 'Neptune', 'Uranus', 'Neptune is smaller across but heavier.'],
  ['Which planet is wider?', 'Uranus', 'Neptune', 'Uranus is slightly wider and lighter.'],
  ['Which planet turns more slowly?', 'Venus', 'Mars', 'One turn of Venus takes about 243 Earth days.'],
  ['Which planet has the hotter surface on average?', 'Venus', 'Mercury', 'Its thick atmosphere traps the heat.'],
  ['Which metal is denser?', 'Gold', 'Lead', 'About 19.3 against 11.3 grams per cubic cm.'],
  ['Which melts at a higher temperature?', 'Iron', 'Copper', '1,538 °C against 1,085 °C.'],
  ['Who has more separate bones?', 'A newborn baby', 'An adult', 'Many bones fuse as we grow.'],
  ['Which is closer to the equator?', 'Chennai', 'Bangkok', 'About 13.1° against 13.8° north.'],
  ['Which city is farther west?', 'Reno, Nevada', 'Los Angeles', 'The California coast slants east as it goes south.'],
  ['Which continent reaches farther south?', 'South America', 'Africa', 'By more than 20 degrees of latitude.'],
  ['Which is larger?', 'India', 'Greenland', 'About 3.3 against 2.2 million square km. Many maps suggest otherwise.'],
  ['Which continent is larger?', 'Africa', 'North America', 'About 30 against 24 million square km.'],
  ['Which lake is deeper?', 'Baikal', 'Superior', 'Baikal is the deepest lake on Earth.'],
  ['Which was published first?', 'A Christmas Carol', 'On the Origin of Species', '1843 and 1859.'],
  ['Who was born first?', 'Gandhi', 'Einstein', '1869 and 1879.'],
  ['Who was born first?', 'Mozart', 'Beethoven', '1756 and 1770.'],
  ['Which was patented first?', 'A fax machine', 'The telephone', '1843 and 1876.'],
  ['Which came first?', 'The start of the Taj Mahal', 'The founding of Harvard', '1632 and 1636.'],
  ['Which company is older?', 'Nintendo', 'Ford', '1889 and 1903. Nintendo began with playing cards.'],
  ['Which planet has more moons?', 'Mars', 'Earth', 'Mars has two.'],
  ['Where does sound travel faster?', 'In water', 'In air', 'More than four times faster.'],
  ['Which runs faster?', 'A cheetah', 'A pronghorn', 'The pronghorn wins over longer distances.'],
  ['How many hearts does an octopus have?', 'Three', 'One', 'Two serve the gills.'],
  ['Which has the larger brain?', 'A sperm whale', 'An elephant', 'The largest brain of any animal.'],
  ['Which is pregnant for longer?', 'An elephant', 'A blue whale', 'Close to 22 months against about a year.'],
  ['Which has the higher atomic number?', 'Tin', 'Silver', '50 and 47.'],
  ['Which gas is there more of in the air?', 'Argon', 'Carbon dioxide', 'Argon is close to 1% of the air.'],
  ['Which is more common in the Earth’s crust?', 'Silicon', 'Aluminium', 'Only oxygen is more common than silicon.'],
  ['Which mountain is higher?', 'K2', 'Kangchenjunga', 'By about 25 metres.'],
  ['Which city sits higher above the sea?', 'Mexico City', 'Denver', 'About 2,240 m against 1,600 m.'],
  ['Which country covers more time zones?', 'France', 'Russia', 'France’s overseas territories take it to 12.'],
  ['Which country has the longer coastline?', 'Canada', 'Indonesia', 'The longest in the world.'],
  ['Which country has more ancient pyramids?', 'Sudan', 'Egypt', 'The Kushite kings built about 200 of them.'],
  ['Which happened first?', 'The Chernobyl accident', 'The fall of the Berlin Wall', '1986 and 1989.'],
  ['Which happened first?', 'Shakespeare’s death', 'Newton’s birth', '1616 and 1643.'],
  ['Which is larger?', 'Texas', 'Mainland France', 'About 696,000 against 550,000 square km.'],
  ['Which country is larger?', 'Japan', 'Germany', 'About 378,000 against 357,000 square km.'],
  ['Which country is larger?', 'Italy', 'United Kingdom', 'About 301,000 against 244,000 square km.'],
  ['Which Indian state is larger?', 'Rajasthan', 'Maharashtra', 'About 342,000 against 308,000 square km.'],
  ['Which happened first?', 'Everest climbed to the top', 'A person in space', '1953 and 1961.'],
  ['Who has more teeth?', 'An adult dog', 'An adult human', '42 against 32.'],
  ['Which ocean is larger?', 'Atlantic', 'Indian', 'Only the Pacific is larger than the Atlantic.'],
  ['Celsius and Fahrenheit show the same number at which temperature?', '−40', '−32', 'The two scales cross there.'],
  ['23 people are in a room. How likely is a shared birthday?', 'More than half', 'Less than half', 'About 50.7%.'],
  ['Is 91 a prime number?', 'No', 'Yes', '7 × 13.'],
  ['Which is larger?', 'One seventh', '14%', 'One seventh is about 14.29%.'],
  ['Which is farther from London?', 'Delhi', 'New York', 'About 6,700 km against 5,600 km.'],
  ['Which came first?', 'Insulin given to a patient', 'The discovery of penicillin', '1922 and 1928.'],
  ['Which came first?', 'The modern Olympics', 'The football World Cup', '1896 and 1930.'],
  ['Which appeared on Earth first?', 'Sharks', 'Trees', 'Sharks go back more than 400 million years.'],
  ['Tyrannosaurus rex lived closer in time to which?', 'Us', 'Stegosaurus', 'About 66 million years against about 80 million.'],
  ['Which is the larger desert?', 'Antarctica', 'The Sahara', 'A desert is defined by how little falls from the sky, not heat.'],
  ['Which planet moves faster around the Sun?', 'Earth', 'Mars', 'Closer planets move faster.'],
  ['Which country is farther south?', 'New Zealand', 'South Africa', 'New Zealand reaches past 46° south.'],
  ['Which happened first?', 'The first photograph', 'The first telephone call', 'The 1820s and 1876.'],
];
