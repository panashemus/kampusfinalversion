// Server use only. These original study cues reflect topics observed in the
// reviewed collection. They contain no source excerpts or student work.
const referenceTopics: Record<string, ReadonlyArray<[RegExp, string]>> = {
  CHE101: [
    [/\b(stoichiometry|limiting (?:reagent|reactant)|moles?|theoretical yield)\b/i, 'For reaction calculations, check the balanced equation, convert quantities to moles, compare the mole ratios and retain units and significant figures.'],
    [/\b(atomic structure|chemical bonding|electron configuration|orbitals?)\b/i, 'Check electron counts and charge before assigning configurations. For bonding questions, connect the proposed structure to the electronic evidence.'],
    [/\b(ideal gas|gas law|gas laws)\b/i, 'For ideal gas calculations, match pressure and volume units to the gas constant and use an absolute temperature.'],
    [/\b(equilibrium|reaction quotient)\b/i, 'Distinguish the equilibrium constant from the reaction quotient. If predicting a shift, state which comparison or constraint justifies it.'],
  ],
  BIO111: [
    [/\b(cell membrane|diffusion|osmosis)\b/i, 'Specify the substance moving, the direction of its gradient, and the role of the membrane. Do not treat osmosis and solute diffusion as interchangeable.'],
    [/\b(mitosis|meiosis)\b/i, 'Track the cell stage, chromosome number and what separates. Compare the outcomes rather than just listing stage names.'],
    [/\b(cellular respiration|glycolysis|transcription)\b/i, 'Identify the process, its location and the principal inputs and outputs before explaining the mechanism.'],
  ],
  PHY112: [
    [/\b(collision|collisions|momentum|impulse)\b/i, 'Define the system and sign convention. Check external impulse before using momentum conservation, and distinguish momentum conservation from kinetic energy conservation.'],
    [/\b(projectile|kinematics|vectors?)\b/i, 'Specify axes and split vectors into components. Carry the same sign convention through the kinematic equations and verify units.'],
    [/\b(forces?|energy|viscosity)\b/i, 'State the physical assumptions and identify the relevant quantities and units. Check if a force balance or an energy argument actually applies to the system.'],
  ],
};

export function resolveKriticModule(text: string): string | undefined {
  const codes = new Set(
    Array.from(text.matchAll(/\b(CHEM?[ -]?101|BIO[ -]?111|PHY[ -]?112)\b/gi),
      ([code]) => code.toUpperCase().replace(/[ -]/g, '').replace(/^CHEM101$/, 'CHE101')),
  );
  return codes.size === 1 ? Array.from(codes)[0] : undefined;
}

export function getKriticModuleReference(text: string) {
  const moduleCode = resolveKriticModule(text);
  if (!moduleCode) return undefined;
  const cues = referenceTopics[moduleCode].filter(([pattern]) => pattern.test(text))
    .slice(0, 2).map(([, cue]) => cue);
  return cues.length ? { module: moduleCode, cues } : undefined;
}
