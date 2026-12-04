const topics = [
  { match: /\b(domicile|lex situs|lex domicilii|conflict of laws|private international law|testamentary capacity)\b/i,
    feedback: "Separate the forum, the issue, the connecting factor and the governing law. Identify whose domicile matters and at what date. Distinguish jurisdiction, formal validity, capacity and distribution. Apply each statutory condition to a proved fact. Check the country before citing a statute.",
    sources: "For South Africa only: Domicile Act 3 of 1992 s 1(2) requires lawful presence and intent to settle indefinitely (https://www.justice.gov.za/legislation/acts/1992-003.pdf). Wills Act 7 of 1953 s 4 sets capacity at age sixteen or older subject to mental capacity at execution (https://www.justice.gov.za/legislation/acts/1953-07.pdf). Use only when relevant." },
  { match: /\b(customary law|roman[- ]dutch|bechuanaland|unity dow|botswana.{0,15}legal (history|system))\b/i,
    feedback: "Organise by legal period. For each instrument explain who gained power, over which matters, and what changed in practice. Distinguish a judgment from a later legislative amendment.", sources: "" },
  { match: /\b(twelve tables|12 tables|decemvir|roman law)\b/i,
    feedback: "Connect each historical rule to a practical consequence. To argue reception into modern Botswana, identify an intervening authority. A resemblance alone supports a comparison.", sources: "" },
  { match: /\b(jurisprudence|legal positivism|law and morality|separation thesis|natural law)\b/i,
    feedback: "State each theorist's test for legal validity. Apply rival tests to the same example. Separate legal obligation, institutional discipline and moral evaluation. Test the conclusion with a counterexample.", sources: "" }
];
export function lawTeachingContext(question: string, priorUserQuestion = ""): string {
  const followup = /^(?:why|how so|explain (?:that|more)|give (?:me )?an example|continue|what next|help me revise)[?!. ]*$/i.test(question.trim());
  const text = followup ? priorUserQuestion : question;
  const topic = topics.find(item => item.match.test(text));
  if (!topic && !/\b(law essay|law assignment|legal argument|law of succession|law module)\b/i.test(text)) return "";
  return [
    "Academic law coaching. For feedback assess accuracy, relevance, use of authority on facts, argument and counterargument, paragraph organisation, and a conclusion answering the issue. Choose the highest-impact revision and give a self-check. Use the supplied rubric if present. Never infer a numerical grade or the question from a marked example.",
    "Attribute student propositions, actual lecturer annotations, your independent critique, and verified authorities separately. Ticks alone do not establish a holding or explain a deduction. Identify missing facts, jurisdiction, date, question and rubric when material. Treat unverifiable citations as leads. Cite a rule as verified only when supported by an identified source actually supplied.",
    topic?.feedback, topic?.sources
  ].filter(Boolean).join("\n");
}
