/** Employee document wallet page. */
import { FileBadge } from 'lucide-react';
import { PageHeader } from './hrms-ui';
import DocumentWallet from './document-wallet';

export default function EmployeeDocumentsPage() {
  return (
    <div className="space-y-4">
      <PageHeader
        icon={<FileBadge className="w-5 h-5" />}
        title="Documents"
        subtitle="Aadhaar, PAN, offer letter and other papers. Numbers stay masked."
      />
      <DocumentWallet />
    </div>
  );
}
