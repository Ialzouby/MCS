import importedPages from '../../content/public-pages.json';

export const organization = 'Muslim Cancer Support';
export const origin = 'https://muslimcancersupport.org';
export const donationUrl = 'https://givebutter.com/muslimcancersupport';
export const contactEmail = 'muslimcs.org@gmail.com';
export const newsletterUrl = `${origin}/contact-us#block-d3080a7f64807f7f9abc`;
export const communityUrl = 'https://www.facebook.com/groups/muslimcancersupport/';
export const directoryUrl = 'https://docs.google.com/spreadsheets/d/1GQ3VL_83_2ZqRsT6BLqcIcEst9NwqnSk5V2VDayCS_I/edit?gid=1496992909#gid=1496992909';

export type PublicPage = { title: string; html: string; source: string };
export const pages: Record<string, PublicPage> = importedPages;

export const categories = [
  { slug: 'mental-health-emotional-support', title: 'Mental health & emotional support', description: 'Counseling, crisis support, and help with anxiety, grief, trauma, and distress.', keywords: 'therapy mood counselor coping' },
  { slug: 'spiritual-care-muslim-support', title: 'Spiritual care', description: 'Muslim chaplaincy, Islamic spiritual care, and faith-sensitive guidance through illness.', keywords: 'faith religious chaplain prayer' },
  { slug: 'community-companionship', title: 'Community & companionship', description: 'Peer mentors, support groups, survivor networks, and people who understand the experience.', keywords: 'friends groups mentor social' },
  { slug: 'financial-insurance-legal-help', title: 'Financial, insurance & legal help', description: 'Help with treatment costs, insurance, employment rights, and financial assistance.', keywords: 'money grants costs disability finances' },
  { slug: 'transportation-lodging-daily-needs', title: 'Transportation, lodging & daily needs', description: 'Treatment rides, lodging, meals, and practical help for everyday needs.', keywords: 'travel flights transport food housing ride' },
  { slug: 'caregivers-children-families', title: 'Caregivers, children & families', description: 'Family counseling, caregiver education, and help talking with children about cancer.', keywords: 'parenting kids caregiver family' },
  { slug: 'fertility-family-building', title: 'Fertility & family building', description: 'Fertility preservation, oncofertility education, financial support, and provider locators.', keywords: 'reproductive parent planning fertility' },
  { slug: 'cancer-navigation-treatment-support', title: 'Cancer navigation & treatment support', description: 'Patient navigation, treatment education, second opinions, and clinical trial resources.', keywords: 'cancer center diagnosis young adult clinical chemo' },
  { slug: 'survivorship', title: 'Survivorship', description: 'Follow-up care, wellness, survivor scholarships, and life after treatment.', keywords: 'survivor remission school long-term follow-up' },
  { slug: 'palliative-care-grief', title: 'Palliative care & grief', description: 'Symptom relief, hospice guidance, spiritual care, and bereavement support.', keywords: 'hospice loss death bereavement grieving' },
  { slug: 'north-carolina-triangle', title: 'North Carolina & Triangle resources', description: 'Local hospital programs, Muslim community support, and resources in North Carolina.', keywords: 'triangle raleigh durham chapel hill local nc' },
];

export const downloadCards = [
  { title: 'The 5 most common cancers', file: 'five-common-cancers.pdf', format: 'PDF' },
  { title: 'Skin cancer', file: 'skin-cancer.pdf', format: 'PDF' },
  { title: 'Cervical cancer screening', file: 'cervical-screening.pdf', format: 'PDF' },
  { title: 'Colorectal cancer screening', file: 'colorectal-screening.pdf', format: 'PDF' },
  { title: 'Chronic lymphocytic leukemia', file: 'chronic-lymphocytic-leukemia.png', format: 'Image' },
];
