import type { Metadata } from 'next';
import { SignUpForm } from '@/components/auth/sign-up-form';

export const metadata: Metadata = { title: 'Create an account' };

export default function SignUpPage() {
  return (
    <div className="card portal-form-card">
      <h1>Create an account</h1>
      <p className="lead">We will email you a link to verify your address before you can apply to the community.</p>
      <SignUpForm />
    </div>
  );
}
