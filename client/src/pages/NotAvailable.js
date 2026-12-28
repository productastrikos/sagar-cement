// Shown when someone types a route their role does not show. A politeness, not security: the server enforces the rules that matter.
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { Empty } from '../components/ui';
import { useAuth } from '../lib/auth';
import { homeOf } from '../lib/access';

export default function NotAvailable() {
  const { user } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="page">
      <Empty icon={Lock} title="This page isn't available for your role"
        text={`You are signed in as ${user?.fullName}, ${user?.roleLabel}. The pages in your menu are the ones set up for you.`}
        action={<button type="button" className="app-primary-btn btn-md" onClick={() => navigate(homeOf(user))}>Go to your home page</button>} />
    </div>
  );
}
