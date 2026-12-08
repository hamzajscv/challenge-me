export interface QuizQuestion { id: string; kind?: string; prompt: string; options: string[]; correctIndex: number; explanation?: string }

/** Verified answer keys, stored server-side only. Keyed by <concept>:<subject key>. */
export const QUIZ_BANK: Record<string, QuizQuestion[]> = {
  'number-sequence:sevens': [
    { id: 'q1', prompt: 'What is the next number? 7, 14, 21, 28, ...', options: ['35', '37', '42', '49'], correctIndex: 0 },
    { id: 'q2', prompt: 'Which number is NOT a multiple of 7?', options: ['56', '63', '72', '77'], correctIndex: 2 },
  ],
  'number-sequence:squares': [
    { id: 'q1', prompt: 'What is the next number? 1, 4, 9, 16, 25, ...', options: ['30', '36', '49', '35'], correctIndex: 1 },
    { id: 'q2', prompt: 'What is the 8th square number?', options: ['49', '64', '81', '100'], correctIndex: 1 },
  ],
  'number-sequence:doubling': [
    { id: 'q1', prompt: 'What is the next number? 3, 6, 12, 24, ...', options: ['36', '48', '72', '30'], correctIndex: 1 },
    { id: 'q2', prompt: 'A quantity doubles every step. After 5 steps from 2, what is it?', options: ['16', '32', '64', '128'], correctIndex: 2 },
  ],
  'number-sequence:fib': [
    { id: 'q1', prompt: 'What is the next number? 1, 1, 2, 3, 5, 8, ...', options: ['11', '12', '13', '14'], correctIndex: 2 },
    { id: 'q2', prompt: 'In this sequence, each term is the sum of the previous two. What follows 21?', options: ['34', '33', '35', '42'], correctIndex: 0 },
  ],
  'mental-math:discount': [
    { id: 'q1', prompt: 'An item costs 80 and is discounted by 25%. What is the final price?', options: ['55', '60', '65', '75'], correctIndex: 1 },
    { id: 'q2', prompt: 'Two items cost 30 each with a 10% total discount. What is paid?', options: ['54', '50', '56', '60'], correctIndex: 0 },
  ],
  'mental-math:recipe': [
    { id: 'q1', prompt: 'A recipe for 4 people needs 3 cups of flour. How many cups for 12 people?', options: ['6', '9', '12', '36'], correctIndex: 1 },
    { id: 'q2', prompt: 'If 2 cups serve 5 people, how many cups serve 15 people?', options: ['4', '5', '6', '10'], correctIndex: 2 },
  ],
  'mental-math:fuel': [
    { id: 'q1', prompt: 'A car uses 6 liters per 100 km. How much for 250 km?', options: ['12 L', '15 L', '18 L', '25 L'], correctIndex: 1 },
    { id: 'q2', prompt: 'At 8 liters per 100 km, how far can 20 liters go?', options: ['200 km', '240 km', '250 km', '160 km'], correctIndex: 2 },
  ],
  'mental-math:coins': [
    { id: 'q1', prompt: '3 coins of 2 units and 4 coins of 5 units total how much?', options: ['24', '26', '30', '20'], correctIndex: 1 },
    { id: 'q2', prompt: 'Seven 5-unit coins plus one 10-unit coin equal?', options: ['35', '45', '50', '40'], correctIndex: 1 },
  ],
  'science-fact:light': [
    { id: 'q1', prompt: 'What is the approximate speed of light in vacuum?', options: ['3 x 10^5 km/s', '3 x 10^8 km/s', '3 x 10^3 km/s', '300 km/s'], correctIndex: 0 },
    { id: 'q2', prompt: 'Which color has the shortest wavelength in visible light?', options: ['Red', 'Green', 'Violet', 'Yellow'], correctIndex: 2 },
  ],
  'science-fact:water': [
    { id: 'q1', prompt: 'At standard pressure, at what temperature does water boil?', options: ['90 C', '100 C', '110 C', '0 C'], correctIndex: 1 },
    { id: 'q2', prompt: 'What is solid water called?', options: ['Vapor', 'Ice', 'Frost only', 'Brine'], correctIndex: 1 },
  ],
  'science-fact:cells': [
    { id: 'q1', prompt: 'Which organelle produces most of a cell\u2019s ATP?', options: ['Nucleus', 'Ribosome', 'Mitochondrion', 'Golgi body'], correctIndex: 2 },
    { id: 'q2', prompt: 'Which structure carries genetic information in a cell?', options: ['DNA', 'Cell wall', 'Cytoplasm', 'Vacuole'], correctIndex: 0 },
  ],
  'science-fact:orbits': [
    { id: 'q1', prompt: 'What force keeps planets in orbit around the sun?', options: ['Magnetism only', 'Gravity', 'Friction', 'Wind'], correctIndex: 1 },
    { id: 'q2', prompt: 'Which planet is closest to the Sun?', options: ['Venus', 'Earth', 'Mercury', 'Mars'], correctIndex: 2 },
  ],
  'history-fact:silk-road': [
    { id: 'q1', prompt: 'The Silk Road primarily connected which regions?', options: ['Europe and Asia', 'Africa and America', 'Australia and Asia', 'Europe and Antarctica'], correctIndex: 0 },
    { id: 'q2', prompt: 'Which dynasty is often associated with the opening of the Silk Road?', options: ['Han', 'Tudor', 'Roman Republic', 'Ming'], correctIndex: 0 },
  ],
  'history-fact:printing': [
    { id: 'q1', prompt: 'Who is credited with inventing movable type printing in Europe?', options: ['Gutenberg', 'Newton', 'Da Vinci', 'Columbus'], correctIndex: 0 },
    { id: 'q2', prompt: 'What major change did printing enable in Europe?', options: ['Fewer books', 'Mass production of texts', 'End of literacy', 'Universal war'], correctIndex: 1 },
  ],
  'history-fact:navigation': [
    { id: 'q1', prompt: 'Which instrument helped sailors determine latitude by the stars?', options: ['Astrolabe', 'Thermometer', 'Barometer', 'Telescope only'], correctIndex: 0 },
    { id: 'q2', prompt: 'The magnetic compass originally pointed toward?', options: ['Magnetic north', 'True south', 'The equator', 'The pole star only'], correctIndex: 0 },
  ],
  'history-fact:archives': [
    { id: 'q1', prompt: 'The Library of Alexandria was located in which country?', options: ['Greece', 'Egypt', 'Italy', 'Turkey'], correctIndex: 1 },
    { id: 'q2', prompt: 'What is a primary historical source?', options: ['A modern textbook', 'A contemporary document', 'A documentary', 'A summary article'], correctIndex: 1 },
  ],
  'geography-fact:rivers': [
    { id: 'q1', prompt: 'Which is the longest river in Africa?', options: ['Congo', 'Nile', 'Niger', 'Zambezi'], correctIndex: 1 },
    { id: 'q2', prompt: 'Which river flows through Paris?', options: ['Seine', 'Rhine', 'Danube', 'Loire'], correctIndex: 0 },
  ],
  'geography-fact:deserts': [
    { id: 'q1', prompt: 'Which is the largest hot desert in the world?', options: ['Gobi', 'Sahara', 'Kalahari', 'Atacama'], correctIndex: 1 },
    { id: 'q2', prompt: 'Antarctica is considered a desert because of its low?', options: ['Temperature', 'Precipitation', 'Altitude', 'Wind'], correctIndex: 1 },
  ],
  'geography-fact:capitals': [
    { id: 'q1', prompt: 'What is the capital of Japan?', options: ['Kyoto', 'Osaka', 'Tokyo', 'Nagoya'], correctIndex: 2 },
    { id: 'q2', prompt: 'What is the capital of Canada?', options: ['Toronto', 'Ottawa', 'Montreal', 'Vancouver'], correctIndex: 1 },
  ],
  'geography-fact:mountains': [
    { id: 'q1', prompt: 'Which mountain range separates Europe and Asia?', options: ['Alps', 'Ural Mountains', 'Pyrenees', 'Andes'], correctIndex: 1 },
    { id: 'q2', prompt: 'What is the tallest mountain above sea level?', options: ['K2', 'Everest', 'Kangchenjunga', 'Makalu'], correctIndex: 1 },
  ],
  'technology-fact:networks': [
    { id: 'q1', prompt: 'Which protocol underlies most web page requests?', options: ['FTP', 'HTTP', 'SMTP', 'SSH'], correctIndex: 1 },
    { id: 'q2', prompt: 'What does DNS translate?', options: ['IP to MAC only', 'Domain names to IP addresses', 'Files to packets', 'Passwords to hashes'], correctIndex: 1 },
  ],
  'technology-fact:encryption': [
    { id: 'q1', prompt: 'Which is a symmetric encryption algorithm?', options: ['RSA', 'AES', 'Diffie-Hellman', 'SHA-256'], correctIndex: 1 },
    { id: 'q2', prompt: 'What is a hash function used for?', options: ['Reversible encryption', 'Integrity verification', 'Data compression only', 'Key exchange only'], correctIndex: 1 },
  ],
  'technology-fact:databases': [
    { id: 'q1', prompt: 'What does a relational database primary key guarantee?', options: ['Uniqueness of rows', 'Encryption', 'Backup', 'Compression'], correctIndex: 0 },
    { id: 'q2', prompt: 'Which language is commonly used to query PostgreSQL?', options: ['HTML', 'SQL', 'CSS', 'JSON only'], correctIndex: 1 },
  ],
  'technology-fact:compilers': [
    { id: 'q1', prompt: 'What does a compiler produce from source code?', options: ['Only documentation', 'Executable or intermediate code', 'Only comments', 'A database'], correctIndex: 1 },
    { id: 'q2', prompt: 'Which phase checks syntax and builds a parse tree?', options: ['Linking', 'Parsing', 'Deployment', 'Packaging'], correctIndex: 1 },
  ],
};
