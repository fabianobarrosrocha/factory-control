import PayrollEditor from "@/components/banking/PayrollEditor";

export default function NewPayrollPage({ searchParams }: { searchParams: { edit?: string } }) {
  return <PayrollEditor editId={searchParams.edit} />;
}
