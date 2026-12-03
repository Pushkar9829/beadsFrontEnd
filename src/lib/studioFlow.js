export const STUDIO_PATHS = ['create', 'purpose', 'numerology', 'zodiac', 'planetary', 'profession'];

// Strand lengths offered on each path. "Create your own" (free design) offers 18, 20 or 22 beads.
export function strandSizes(path) {
  return path === 'create' ? [18, 20, 22] : [16, 18, 22];
}

export function strandSizeText(path) {
  const sizes = strandSizes(path);
  return `${sizes.slice(0, -1).join(', ')} or ${sizes[sizes.length - 1]}`;
}

// The strand length in use: the chosen one when it is offered on this path, else 18.
export function strandTargetFor(path, strandCount) {
  const sizes = strandSizes(path);
  const n = Number(strandCount);
  return sizes.includes(n) ? n : sizes.includes(18) ? 18 : sizes[0];
}

// Free-design path: at most this many different crystals on one strand.
export const CREATE_MAX_CRYSTALS = 8;

export function qtyOf(quantities, id) {
  if (!quantities || id == null) return 0;
  const direct = quantities[String(id)];
  if (direct != null) return Number(direct) || 0;
  return Number(quantities[id]) || 0;
}

export function isLayerPath(path) {
  return path !== 'purpose' && path !== 'create' && STUDIO_PATHS.includes(path);
}

export function selectedCrystals(state) {
  return (state.recommended || []).filter((bead) => qtyOf(state.quantities, bead._id) > 0);
}

export function crystalLimits(state) {
  const pool = (state.recommended || []).length;
  const count = selectedCrystals(state).length;
  const wantedMin = Number(state.config?.crystalMin) || 3;
  const wantedMax = state.path === 'create'
    ? CREATE_MAX_CRYSTALS
    : state.path === 'numerology'
      ? Number(state.config?.crystalMaxNumerology) || 8
      : Number(state.config?.crystalMax) || 5;
  const min = Math.max(1, Math.min(wantedMin, pool || wantedMin));
  const max = Math.max(min, wantedMax);
  const ok = count >= min && count <= max;
  let message = '';
  if (!pool) message = 'These crystals are not in the atelier yet.';
  else if (count < min) message = `Choose at least ${min} crystal${min === 1 ? '' : 's'}.`;
  else if (count > max) message = `Keep at most ${max} crystals.`;
  return { count, min, max, pool, ok, message };
}

export function selectionReady(state) {
  if (state.path === 'numerology') {
    return Boolean(state.mulankNumber || state.bhagyankNumber);
  }
  return Boolean(state.layerItem);
}

export function selectionHint(path, config) {
  const mode = (config?.studioModes || []).find((row) => row.slug === path);
  if (mode?.chooseHint) return mode.chooseHint;
  if (path === 'numerology') return 'Enter your date of birth to continue.';
  if (path === 'zodiac') return 'Choose your zodiac sign to continue.';
  if (path === 'planetary') return 'Choose a planet to continue.';
  if (path === 'profession') return 'Choose the work you do to continue.';
  return 'Choose an option to continue.';
}

// Step one of the numerology, zodiac, planetary and profession paths.
const CHOOSE_STEP = {
  id: 'choose',
  label: 'Choose',
  title: 'What is this bracelet for?',
  body: 'Begin with why you wear it. Your choice sets the crystals we suggest next.',
  validate: selectionReady,
  hint: (state) => selectionHint(state.path, state.config),
};

function numbersChosen(state) {
  const picked = (value) => value === true || value === false;
  return picked(state.includeMulankBead) && picked(state.includeBhagyankBead) && picked(state.includeZodiacBead);
}

function intentionBeadsReady(state) {
  return Boolean(state.intention) && selectedCrystals(state).length > 0;
}

function charmReady(state) {
  if (state.config?.charmRequired !== false && !state.charm) return false;
  if (state.threadType === 'steel-core' && !state.wristSize) return false;
  return true;
}

// The purpose path keeps the earlier wizard: one intention, then birth, zodiac, and charm.
export const PURPOSE_FLOW = [
  {
    id: 'purpose',
    label: 'Purpose',
    title: 'Choose a purpose',
    body: 'Start with the feeling you want this piece to hold. Intentions appear only after you choose.',
    validate: (state) => Boolean(state.purpose),
    hint: () => 'Choose a purpose to continue.',
  },
  {
    id: 'intention',
    label: 'Intention',
    title: 'Choose an intention',
    body: 'One intention sets the crystals. Each mapped stone starts on the strand. Turn any of them off before you continue.',
    validate: intentionBeadsReady,
    hint: () => 'Select an intention so its crystals are chosen.',
  },
  {
    id: 'birth',
    label: 'Birth',
    title: 'Date of birth',
    body: 'Your date sets Mulank, Bhagyank, and your zodiac sign. Then choose the number beads and the sign’s crystals.',
    validate: (state) => {
      if (state.path !== 'purpose') return Boolean(state.dateOfBirth);
      if (!state.dateOfBirth) return false;
      if (!numbersChosen(state)) return false;
      const target = [16, 18, 22].includes(Number(state.strandCount)) ? Number(state.strandCount) : 18;
      const total = Object.values(state.quantities || {}).reduce((sum, n) => sum + (Number(n) || 0), 0);
      return total === target;
    },
    hint: (state) => {
      if (!state.dateOfBirth) return 'Choose day, month and year to continue.';
      if (state.path !== 'purpose') return '';
      if (!numbersChosen(state)) return 'Choose yes or no for the Mulank bead, the Bhagyank bead, and the zodiac bead.';
      const target = [16, 18, 22].includes(Number(state.strandCount)) ? Number(state.strandCount) : 18;
      const total = Object.values(state.quantities || {}).reduce((sum, n) => sum + (Number(n) || 0), 0);
      if (total !== target) return `This strand is ${target} beads. You have ${total}. Adjust the counts to match.`;
      return '';
    },
  },
  {
    id: 'charm',
    label: 'Charm',
    title: 'Charm and thread',
    body: 'Pick the charm at the clasp and the thread. Steel core also needs a wrist size.',
    validate: charmReady,
    hint: (state) => {
      if (state.config?.charmRequired !== false && !state.charm) return state.config?.charmHint || 'Choose a charm to continue.';
      if (state.threadType === 'steel-core' && !state.wristSize) return 'Choose a wrist size for steel core thread.';
      return '';
    },
  },
  {
    id: 'review',
    label: 'Review',
    title: 'Review & order',
    body: 'Confirm the composition, then place the piece in your bag.',
    validate: () => true,
    hint: () => '',
  },
];

function strandTarget(state) {
  return strandTargetFor(state.path, state.strandCount);
}

function strandTotal(state) {
  return Object.values(state.quantities || {}).reduce((sum, n) => sum + (Number(n) || 0), 0);
}

function strandMatched(state) {
  return strandTotal(state) === strandTarget(state);
}

function strandHint(state) {
  if (!state.calibration && state.path === 'numerology') return 'Placing the beads…';
  const target = strandTarget(state);
  const total = strandTotal(state);
  if (total !== target) return `This strand is ${target} beads. You have ${total}. Adjust the counts to match.`;
  return '';
}

const PURPOSE_CHARM = PURPOSE_FLOW.find((entry) => entry.id === 'charm');
const PURPOSE_REVIEW = PURPOSE_FLOW.find((entry) => entry.id === 'review');

// No non-purpose path has a birth step: numerology takes the date of birth on its first step,
// and zodiac, planetary and profession strands need none.
const LAYER_FLOW = [
  CHOOSE_STEP,
  {
    id: 'crystals',
    label: 'Crystals',
    title: 'Choose your crystals',
    body: 'Select the stones, then choose a strand of 16, 18, or 22 beads.',
    validate: (state) => selectedCrystals(state).length > 0 && strandTotal(state) === strandTarget(state),
    hint: (state) => {
      if (!selectedCrystals(state).length) return 'Select a crystal to continue.';
      const target = strandTarget(state);
      const total = strandTotal(state);
      if (total !== target) return `Choose ${strandSizeText(state.path)} beads. You have ${total}.`;
      return '';
    },
  },
  {
    id: 'beads',
    label: 'Beads',
    title: 'Beads on this strand',
    body: 'Adjust each crystal until the total matches the strand.',
    validate: strandMatched,
    hint: strandHint,
  },
  PURPOSE_CHARM,
  PURPOSE_REVIEW,
];

const LAYER_CRYSTALS = LAYER_FLOW.find((entry) => entry.id === 'crystals');
const LAYER_BEADS = LAYER_FLOW.find((entry) => entry.id === 'beads');

// "Create your own bracelet": every crystal in the catalog, 18/20/22 beads, charm & thread, preview, order.
const CREATE_FLOW = [
  {
    ...LAYER_CRYSTALS,
    title: 'Choose your crystals',
    body: 'Every crystal in the atelier. Pick the ones you love, then choose a strand of 18, 20 or 22 beads.',
    hint: (state) => {
      const count = selectedCrystals(state).length;
      if (!count) return 'Select at least one crystal to continue.';
      if (count > CREATE_MAX_CRYSTALS) return `Keep at most ${CREATE_MAX_CRYSTALS} different crystals.`;
      return LAYER_CRYSTALS.hint(state);
    },
    validate: (state) => selectedCrystals(state).length <= CREATE_MAX_CRYSTALS && LAYER_CRYSTALS.validate(state),
  },
  LAYER_BEADS,
  PURPOSE_CHARM,
  PURPOSE_REVIEW,
];

// Every step that appears on any path, once, in first-seen order (the admin edits their copy).
export const STUDIO_STEPS = [...PURPOSE_FLOW, ...LAYER_FLOW].filter((entry, i, all) => all.findIndex((e) => e.id === entry.id) === i);

export function flowFor(path) {
  if (path === 'create') return CREATE_FLOW;
  return path === 'purpose' ? PURPOSE_FLOW : LAYER_FLOW;
}

export function stepCountFor(path) {
  return flowFor(path).length;
}

export function stepAt(step, path) {
  const flow = flowFor(path);
  return flow[Math.min(Math.max(Number(step) || 1, 1), flow.length) - 1];
}

export function stepIndexOf(id, path) {
  const index = flowFor(path).findIndex((entry) => entry.id === id);
  return index < 0 ? 1 : index + 1;
}

// Copy can be overridden per step from the admin content panel (Site pages → Customization steps).
// Entries are matched by id so reordering or renaming steps never shifts the wrong copy into a step.
function cmsStep(entry, cmsSteps) {
  return (Array.isArray(cmsSteps) ? cmsSteps : []).find((row) => row?.id === entry.id) || {};
}

export function stepCopy(step, cmsSteps, path) {
  const entry = stepAt(step, path);
  const override = cmsStep(entry, cmsSteps);
  return {
    title: override.title || entry.title,
    body: override.body || entry.body,
    hint: override.hint || '',
  };
}

// Hint shown in the studio dock (and as the error on Next) while a step is not complete:
// the admin-edited hint wins; without one, the built-in hint for the current state.
export function stepHint(entry, state, cmsSteps) {
  const custom = String(cmsStep(entry, cmsSteps).hint || '').trim();
  return custom || entry.hint(state) || '';
}
