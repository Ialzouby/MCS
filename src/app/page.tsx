import type { Metadata } from 'next';
import { Hero } from '@/components/home/hero';
import { Pathways } from '@/components/home/pathways';
import { MissionQuote, Services } from '@/components/home/services';
import { ResourcesPreview } from '@/components/home/resources';
import { Involvement } from '@/components/home/involvement';

export const metadata: Metadata = { alternates: { canonical: '/' } };

export default function Home() {
  return <>
    <Hero />
    <Pathways />
    <Services />
    <MissionQuote />
    <ResourcesPreview />
    <Involvement />
  </>;
}
