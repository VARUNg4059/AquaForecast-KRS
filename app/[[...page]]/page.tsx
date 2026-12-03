import Console from "../../components/Console";
export default async function Page({
  params,
}: {
  params: Promise<{ page?: string[] }>;
}) {
  const { page } = await params;
  return <Console page={page?.join("/") || "dashboard"} />;
}
