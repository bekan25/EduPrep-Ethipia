export interface Grade10DraftQuestion {
  subjectId: string; chapter: string; topic: string; difficulty: 'easy' | 'medium' | 'hard';
  questionType: 'mcq'; promptEn: string; optionsEn: [string, string, string, string];
  correctAnswer: string; explanationEn: string;
}

const q = (subjectId: string, chapter: string, topic: string, promptEn: string, optionsEn: [string,string,string,string], correctAnswer: string, explanationEn: string, difficulty: Grade10DraftQuestion['difficulty']='medium'): Grade10DraftQuestion =>
  ({subjectId, chapter, topic, difficulty, questionType:'mcq', promptEn, optionsEn, correctAnswer, explanationEn});

export const GRADE10_DRAFT_QUESTIONS: Grade10DraftQuestion[] = [
  // Mathematics (8)
  q('math','Algebra','Linear equations','Solve 3x - 7 = 11. What is x?',['4','5','6','7'],'6','Add 7 to both sides: 3x = 18, then divide by 3.','easy'),
  q('math','Algebra','Quadratic equations','Which pair are the roots of x² - 5x + 6 = 0?',['1 and 6','2 and 3','-2 and -3','-1 and -6'],'2 and 3','Factor the expression as (x - 2)(x - 3) = 0.','medium'),
  q('math','Geometry','Pythagorean theorem','A right triangle has legs 6 cm and 8 cm. What is the hypotenuse?',['7 cm','9 cm','10 cm','14 cm'],'10 cm','By the Pythagorean theorem, c = √(6² + 8²) = √100 = 10 cm.','easy'),
  q('math','Statistics','Mean','Find the arithmetic mean of 4, 6, 8, 10 and 12.',['6','7','8','9'],'8','The sum is 40 and there are 5 values, so the mean is 40/5 = 8.','easy'),
  q('math','Functions','Linear functions','For f(x) = 2x + 3, what is f(-2)?',['-7','-1','1','7'],'-1','Substitute x = -2: f(-2) = 2(-2) + 3 = -1.','easy'),
  q('math','Probability','Simple probability','A fair six-sided die is rolled once. What is the probability of getting an even number?',['1/6','1/3','1/2','2/3'],'1/2','The even outcomes are 2, 4 and 6: three of six equally likely outcomes.','easy'),
  q('math','Sequences','Arithmetic sequences','An arithmetic sequence begins 5, 9, 13, ... What is its 10th term?',['37','39','41','45'],'41','The common difference is 4; a₁₀ = 5 + 9(4) = 41.','medium'),
  q('math','Mensuration','Circle area','What is the area of a circle with radius 7 cm? Use π = 22/7.',['44 cm²','77 cm²','154 cm²','308 cm²'],'154 cm²','Area = πr² = (22/7) × 7 × 7 = 154 cm².','easy'),

  // English (6)
  q('english','Grammar','Subject-verb agreement','Choose the grammatically correct sentence.',['The students is ready.','The student are ready.','The students are ready.','The students was ready.'],'The students are ready.','The plural subject “students” takes the plural verb “are”.','easy'),
  q('english','Grammar','Conditionals','Complete: If I had more time, I _____ another language.',['learn','will learn','would learn','learned'],'would learn','The second conditional uses if + past simple and would + base verb.','medium'),
  q('english','Vocabulary','Word meaning','Which word is closest in meaning to “scarce”?',['Plentiful','Rare','Ordinary','Huge'],'Rare','“Scarce” means insufficient in quantity or difficult to find.','easy'),
  q('english','Grammar','Passive voice','Choose the correct passive form of “The committee approved the plan.”',['The plan approved the committee.','The plan was approved by the committee.','The plan is approving the committee.','The committee was approved by the plan.'],'The plan was approved by the committee.','The past simple passive is was/were + past participle.','medium'),
  q('english','Reading skills','Inference','A text says a road was wet and people carried umbrellas. Which inference is best supported?',['It had probably rained.','It was certainly snowing.','The road was newly built.','Everyone was going to school.'],'It had probably rained.','Wet roads and umbrellas together reasonably suggest recent rain, but do not prove it.','medium'),
  q('english','Grammar','Relative clauses','Choose the correct relative pronoun: “The woman _____ teaches us is from Adama.”',['which','whose','who','where'],'who','“Who” refers to a person and functions as the subject of the relative clause.','easy'),

  // Physics (6)
  q('physics','Motion','Speed','A car travels 150 km in 3 hours. What is its average speed?',['30 km/h','45 km/h','50 km/h','60 km/h'],'50 km/h','Average speed = distance/time = 150/3 = 50 km/h.','easy'),
  q('physics','Forces','Newton’s second law','What net force accelerates a 4 kg object at 3 m/s²?',['7 N','12 N','16 N','24 N'],'12 N','Newton’s second law gives F = ma = 4 × 3 = 12 N.','easy'),
  q('physics','Energy','Gravitational potential energy','An object of mass 2 kg is lifted 5 m. Taking g = 10 m/s², what gain in gravitational potential energy occurs?',['10 J','25 J','50 J','100 J'],'100 J','The gain is mgh = 2 × 10 × 5 = 100 J.','medium'),
  q('physics','Electricity','Ohm’s law','A 12 V source is connected across a 4 Ω resistor. What current flows?',['2 A','3 A','4 A','48 A'],'3 A','Ohm’s law gives I = V/R = 12/4 = 3 A.','easy'),
  q('physics','Waves','Wave properties','A wave has frequency 5 Hz and wavelength 2 m. What is its speed?',['2.5 m/s','7 m/s','10 m/s','25 m/s'],'10 m/s','Wave speed v = fλ = 5 × 2 = 10 m/s.','medium'),
  q('physics','Heat','Thermal equilibrium','Two objects at different temperatures are placed in thermal contact. Net heat flows naturally from:',['Colder to hotter','Hotter to colder','The smaller to the larger','The heavier to the lighter'],'Hotter to colder','Net thermal energy transfer occurs from higher temperature to lower temperature.','easy'),

  // Chemistry (6)
  q('chemistry','Atomic structure','Subatomic particles','Which subatomic particle has a negative electric charge?',['Proton','Neutron','Electron','Nucleus'],'Electron','Electrons carry negative charge; protons are positive and neutrons are neutral.','easy'),
  q('chemistry','Periodic table','Groups','Elements in the same main-group column of the periodic table generally have the same number of:',['Neutrons','Valence electrons','Electron shells','Isotopes'],'Valence electrons','For main-group elements, the group is related to the number of valence electrons.','medium'),
  q('chemistry','Chemical bonding','Ionic bonding','Which description best explains ionic bond formation in sodium chloride?',['Sharing electrons equally','Transfer of an electron from sodium to chlorine','Sharing protons','Transfer of neutrons'],'Transfer of an electron from sodium to chlorine','Sodium loses one electron and chlorine gains it, forming oppositely charged ions.','medium'),
  q('chemistry','Acids and bases','pH','At 25°C, a solution with pH 3 is best described as:',['Strongly basic','Neutral','Acidic','A pure salt'],'Acidic','A pH below 7 indicates an acidic solution; pH 3 is acidic.','easy'),
  q('chemistry','Chemical reactions','Conservation of mass','In a closed system, the total mass during a chemical reaction:',['Always increases','Always decreases','Remains constant','Becomes zero'],'Remains constant','Atoms are rearranged in a chemical reaction; total mass is conserved in a closed system.','medium'),
  q('chemistry','Mixtures','Separation techniques','Which method is most suitable for separating sand from water?',['Distillation','Filtration','Chromatography','Sublimation'],'Filtration','Sand is an insoluble solid, so filter paper can retain it while water passes through.','easy'),

  // Biology (6)
  q('biology','Cell biology','Cell organelles','Which organelle is the main site of aerobic cellular respiration?',['Ribosome','Mitochondrion','Nucleus','Golgi apparatus'],'Mitochondrion','Mitochondria generate most ATP during aerobic respiration in eukaryotic cells.','easy'),
  q('biology','Genetics','DNA','What is the main role of DNA in a cell?',['Store hereditary information','Produce cellular heat','Digest food','Transport oxygen'],'Store hereditary information','DNA stores genetic instructions used in growth, function and reproduction.','easy'),
  q('biology','Plant biology','Photosynthesis','Which gas is absorbed by green plants during photosynthesis?',['Oxygen','Nitrogen','Carbon dioxide','Hydrogen'],'Carbon dioxide','Plants use carbon dioxide and water to produce sugars, releasing oxygen in photosynthesis.','easy'),
  q('biology','Ecology','Food chains','In a simple food chain, green plants are classified as:',['Primary consumers','Producers','Decomposers','Top predators'],'Producers','Plants make organic food using light energy and form the producer level.','easy'),
  q('biology','Human physiology','Circulation','Which blood vessels carry blood away from the heart?',['Veins','Capillaries','Arteries','Alveoli'],'Arteries','Arteries carry blood away from the heart; veins return it.','easy'),
  q('biology','Cell division','Mitosis','What is the usual outcome of mitosis in a diploid body cell?',['Four genetically different cells','Two genetically similar daughter cells','One haploid cell','Two cells with half the chromosomes'],'Two genetically similar daughter cells','Mitosis normally produces two daughter cells with the same chromosome number as the parent cell.','medium'),

  // Geography (5)
  q('geography','Map skills','Scale','A map scale is 1:100,000. A distance of 2 cm on the map represents:',['200 m','1 km','2 km','20 km'],'2 km','At 1:100,000, 1 cm represents 100,000 cm = 1 km; 2 cm represents 2 km.','medium'),
  q('geography','Climate','Weather and climate','Which statement best distinguishes climate from weather?',['Climate is daily; weather is long-term.','Climate describes long-term patterns; weather describes short-term conditions.','They mean exactly the same thing.','Weather is measured only in oceans.'],'Climate describes long-term patterns; weather describes short-term conditions.','Weather refers to short-term atmospheric conditions; climate summarizes patterns over many years.','easy'),
  q('geography','Physical geography','River processes','Which process primarily wears away a river channel?',['Deposition','Erosion','Condensation','Evaporation'],'Erosion','Moving water and transported sediment erode the river bed and banks.','easy'),
  q('geography','Population','Population density','Population density is calculated by dividing population by:',['Birth rate','Land area','Death rate','Annual rainfall'],'Land area','Population density = number of people / land area, commonly people per km².','easy'),
  q('geography','Ethiopian geography','Highlands','The Ethiopian Highlands are especially important because they:',['Contain no rivers','Influence climate and provide headwaters for major rivers','Are entirely below sea level','Have no agricultural activity'],'Influence climate and provide headwaters for major rivers','The highlands affect rainfall and are the source region for several major river systems.','medium'),

  // History (5)
  q('history','Historical methods','Sources','Which is an example of a primary historical source?',['A modern textbook summary','A diary written by a participant at the time','A recent documentary commentary','A current encyclopedia entry'],'A diary written by a participant at the time','A primary source was created during the period or by someone directly involved.','easy'),
  q('history','Ethiopian history','Aksum','The ancient Aksumite kingdom is particularly known for its:',['Pyramids in Giza','Coinage, inscriptions and long-distance trade','Industrial steam engines','Mongol cavalry'],'Coinage, inscriptions and long-distance trade','Aksum was a major trading state with distinctive coins and inscriptions.','easy'),
  q('history','African history','Colonialism','Which statement best describes the Berlin Conference of 1884–1885?',['It ended all European colonialism.','European powers discussed rules for colonization and claims in Africa.','It established the African Union.','It began the First World War.'],'European powers discussed rules for colonization and claims in Africa.','The conference formalized principles used by European powers during the Scramble for Africa.','medium'),
  q('history','Historical thinking','Chronology','Why do historians use timelines?',['To prove every source is accurate','To arrange events in chronological order','To replace evidence','To predict exact future events'],'To arrange events in chronological order','Timelines help show sequence, duration and relationships between historical events.','easy'),
  q('history','Ethiopian history','Adwa','The Battle of Adwa in 1896 is historically significant because it:',['Marked Ethiopia’s victory over invading Italian forces','Ended the Second World War','Founded the United Nations','Was fought during the 1970s'],'Marked Ethiopia’s victory over invading Italian forces','Ethiopian forces defeated Italy at Adwa, preserving Ethiopia’s independence at that time.','easy'),

  // Economics (5)
  q('economics','Basic concepts','Opportunity cost','Opportunity cost is best defined as:',['The money price only','The next best alternative forgone','Total revenue','A government tax'],'The next best alternative forgone','Opportunity cost is the value of the best alternative sacrificed when making a choice.','easy'),
  q('economics','Demand and supply','Demand','According to the law of demand, other things equal, when price rises, quantity demanded usually:',['Rises','Falls','Stays fixed in every case','Becomes unlimited'],'Falls','The law of demand states an inverse relationship between price and quantity demanded, ceteris paribus.','easy'),
  q('economics','Production','Factors of production','Which factor of production includes machinery and tools used to make goods?',['Land','Labour','Capital','Entrepreneurship'],'Capital','Capital includes produced resources such as machinery, tools and buildings used in production.','easy'),
  q('economics','Macroeconomics','Inflation','Inflation refers to:',['A sustained rise in the general price level','A fall in all wages only','An increase in one product’s quality','A decrease in population'],'A sustained rise in the general price level','Inflation is a sustained increase in the overall price level, reducing purchasing power.','easy'),
  q('economics','Markets','Equilibrium','A market is in equilibrium when:',['Demand is always zero','Quantity demanded equals quantity supplied','Supply is greater than demand at every price','Government sets every price'],'Quantity demanded equals quantity supplied','At equilibrium price, planned quantity demanded equals planned quantity supplied.','medium'),

  // Information Technology (3)
  q('it','Computer fundamentals','Hardware and software','Which item is system software?',['A word-processing document','An operating system','A photograph','A spreadsheet formula'],'An operating system','An operating system manages hardware and provides services for application software.','easy'),
  q('it','Digital literacy','Cybersecurity','Which action best protects an online account?',['Reuse one short password everywhere','Share passwords with friends','Use a unique strong password and multi-factor authentication','Disable all security updates'],'Use a unique strong password and multi-factor authentication','Unique passwords limit credential reuse risk; MFA adds another authentication factor.','easy'),
  q('it','Data and networks','Computer networks','What is the main purpose of a computer network?',['To connect devices for communication and resource sharing','To make every file public','To remove the need for electricity','To prevent all software updates'],'To connect devices for communication and resource sharing','Networks allow connected devices to exchange data and share resources such as printers or internet access.','easy'),
];

if (GRADE10_DRAFT_QUESTIONS.length !== 50) {
  throw new Error(`Expected 50 Grade 10 questions; found ${GRADE10_DRAFT_QUESTIONS.length}`);
}
