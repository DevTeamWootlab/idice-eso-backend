import {
  ACCELERATION_QUESTIONS,
  INCUBATION_QUESTIONS,
  checkAnswers,
  deriveAccelerationColumns,
  deriveIncubationColumns,
} from './prd-questions';

const DECK = { url: 'https://res.cloudinary.com/demo/raw/upload/v1/beneficiary-documents/deck.pdf', name: 'deck.pdf' };

const VALID_INCUBATION = {
  ventureName: 'AgroLink',
  sector: 'Agriculture',
  stage: 'Prototype',
  ventureDescription: 'A marketplace linking smallholder farmers to buyers.',
  problem: 'Farmers lose produce because they cannot reach buyers.',
  solution: 'A USSD marketplace that matches farmers with buyers.',
  innovationUse: 'USSD and a web dashboard.',
  targetCustomer: 'Smallholder farmers and wholesale buyers.',
  validationEvidence: 'Interviewed 40 farmers.',
  marketOpportunity: 'Millions of smallholder farmers in Nigeria.',
  revenueModel: 'A small commission on each sale.',
  progress: ['Idea developed', 'Prototype developed'],
  applyingAs: 'Team',
  teamDescription: 'Three founders: product, engineering and operations.',
  teamPositioning: 'We grew up in farming families.',
  priorSupport: 'No',
  supportAreas: ['Mentorship', 'Funding Readiness'],
  milestones: 'Launch MVP, sign 100 farmers, run a pilot.',
  biggestChallenge: 'Funding for field operations.',
  availability: 'Yes',
};

const VALID_ACCELERATION = {
  countryOfResidence: 'Nigeria',
  linkedinOrWebsite: 'https://linkedin.com/in/founder',
  primaryRole: 'Chief Executive Officer',
  fullTimeFounder: 'Yes',
  hasCoFounder: 'Yes',
  foundedBefore: 'No',
  companyName: 'PayNexus Ltd',
  cacRegistered: 'Yes',
  cacNumber: 'RC1234567',
  headquartersState: 'Kwara',
  sector: 'Financial Services',
  companyDescription: 'Payments for small retailers.',
  coreProduct: 'A point-of-sale app.',
  revenueModel: 'Transaction fees.',
  businessModelType: 'B2B',
  operationsStart: '2023-04',
  fullTimeDuration: '1–2 years',
  stage: 'Seed',
  technology: 'React Native and Node.js',
  problem: 'Small retailers cannot accept card payments cheaply.',
  founderAdvantage: 'Ten years in retail banking.',
  differentiation: 'Lower fees and offline support.',
  totalAddressableMarketUsd: 50000000,
  accessibility: 'Yes, retailers without bank terminals can now take payments.',
  founderIntroVideo: 'https://youtu.be/founder-intro',
  productDemoLink: 'https://paynexus.example/demo',
  hasActiveUsers: 'Yes',
  activeUsers: 1200,
  payingCustomers: 300,
  hasTractionEvidence: 'Yes',
  tractionItems: ['Revenue from any source'],
  tractionEvidenceLink: 'https://drive.google.com/folder/x',
  annualRevenueUsd: 40000,
  monthlyRevenueThreeMonthsAgo: 3000,
  pitchDeck: DECK,
  growthBottleneck: 'We cannot afford enough field agents to onboard retailers.',
  bottleneckImpact: 'We could onboard five times as many retailers each month.',
  raisedCapital: 'Yes',
  capitalRaisedUsd: 25000,
  investmentTypes: ['Grants', 'Angel investment'],
  goToMarket: 'Field agents in market clusters, then referrals between retailers.',
  twelveMonthMilestones: '10,000 retailers and break-even.',
  accurateAndComplete: true,
  leadFounderParticipation: true,
  dataUseConsent: true,
  postProgrammeUpdates: true,
};

describe('PRD question answers', () => {
  it('accepts a complete incubation application', () => {
    expect(checkAnswers(INCUBATION_QUESTIONS, VALID_INCUBATION)).toEqual([]);
  });

  it('accepts a complete acceleration application', () => {
    expect(checkAnswers(ACCELERATION_QUESTIONS, VALID_ACCELERATION)).toEqual([]);
  });

  it('requires follow-up answers only when their trigger is chosen', () => {
    expect(checkAnswers(INCUBATION_QUESTIONS, { ...VALID_INCUBATION, priorSupport: 'Yes' })).toContain('priorSupportDetails is required');
    expect(checkAnswers(INCUBATION_QUESTIONS, { ...VALID_INCUBATION, availability: 'No' })).toContain('availabilityExplanation is required');
    expect(checkAnswers(INCUBATION_QUESTIONS, { ...VALID_INCUBATION, sector: 'Other' })).toContain('sectorOther is required');
    expect(checkAnswers(INCUBATION_QUESTIONS, { ...VALID_INCUBATION, progress: ['Other'] })).toContain('progressOther is required');
    expect(checkAnswers(INCUBATION_QUESTIONS, { ...VALID_INCUBATION, supportAreas: ['Other'], supportAreasOther: 'Export licensing' })).toEqual([]);
    const noCapital = { ...VALID_ACCELERATION, raisedCapital: 'No' } as Record<string, unknown>;
    delete noCapital.capitalRaisedUsd;
    delete noCapital.investmentTypes;
    expect(checkAnswers(ACCELERATION_QUESTIONS, noCapital)).toEqual([]);
    const noLinkedin = { ...VALID_ACCELERATION } as Record<string, unknown>;
    delete noLinkedin.linkedinOrWebsite;
    expect(checkAnswers(ACCELERATION_QUESTIONS, noLinkedin)).toEqual([]);
    expect(checkAnswers(ACCELERATION_QUESTIONS, { ...VALID_ACCELERATION, businessModelType: 'Other' })).toContain('businessModelTypeOther is required');
  });

  it('keeps "I have not raised any funding" on its own and requires revenue and both videos', () => {
    expect(
      checkAnswers(ACCELERATION_QUESTIONS, { ...VALID_ACCELERATION, investmentTypes: ['Grants', 'I have not raised any funding'] }),
    ).toContain('investmentTypes cannot combine "I have not raised any funding" with another option');
    const missing = { ...VALID_ACCELERATION } as Record<string, unknown>;
    delete missing.annualRevenueUsd;
    delete missing.founderIntroVideo;
    expect(checkAnswers(ACCELERATION_QUESTIONS, missing)).toEqual(
      expect.arrayContaining(['annualRevenueUsd is required', 'founderIntroVideo is required']),
    );
    expect(checkAnswers(ACCELERATION_QUESTIONS, { ...VALID_ACCELERATION, launched: 'Yes' })).toContain('launched is not a recognised question');
    expect(checkAnswers(ACCELERATION_QUESTIONS, { ...VALID_ACCELERATION, goToMarket: 'word '.repeat(201) })).toContain('goToMarket must not exceed 200 words');
  });

  it('rejects unknown keys, unlisted options and word limits', () => {
    const problems = checkAnswers(INCUBATION_QUESTIONS, {
      ...VALID_INCUBATION,
      sector: 'Space',
      ventureDescription: 'word '.repeat(51),
      extra: 'x',
    });
    expect(problems).toEqual(
      expect.arrayContaining([
        'extra is not a recognised question',
        'sector must be one of the listed options',
        'ventureDescription must not exceed 50 words',
      ]),
    );
  });

  it('requires the pitch deck upload and every acceleration declaration', () => {
    const problems = checkAnswers(ACCELERATION_QUESTIONS, {
      ...VALID_ACCELERATION,
      pitchDeck: { url: 'https://evil.example/deck.pdf' },
      postProgrammeUpdates: false,
    });
    expect(problems).toEqual(
      expect.arrayContaining(['pitchDeck was not uploaded through this form', 'postProgrammeUpdates must be confirmed']),
    );
  });

  it('derives the summary columns used by ESO and admin views', () => {
    expect(deriveIncubationColumns(VALID_INCUBATION)).toMatchObject({
      sectorFocus: 'Agriculture',
      currentStage: 'Prototype',
      teamSizeAndRoles: 'Three founders: product, engineering and operations.',
      availableForFullDuration: true,
    });
    expect(deriveAccelerationColumns(VALID_ACCELERATION)).toMatchObject({
      registeredBusinessName: 'PayNexus Ltd',
      cacRegistrationNumber: 'RC1234567',
      yearFounded: 2023,
      developmentStage: 'Seed',
      hasRaisedExternalFunding: true,
      fundingSourceDetails: 'Grants; Angel investment',
      primaryGrowthChallenge: 'We cannot afford enough field agents to onboard retailers.',
      twelveMonthGrowthTarget: '10,000 retailers and break-even.',
      pitchDeckStorageKey: DECK.url,
    });
    expect(deriveAccelerationColumns({ ...VALID_ACCELERATION, cacRegistered: 'No' }).cacRegistrationNumber).toBeNull();
  });
});
