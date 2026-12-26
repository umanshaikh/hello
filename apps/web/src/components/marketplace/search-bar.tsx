import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function SearchBar({
  defaultValue = "",
  placeholder = "Search SaaS, AI tools, e-commerce, mobile apps...",
  action = "/explore",
}: {
  defaultValue?: string;
  placeholder?: string;
  action?: string;
}) {
  return (
    <form
      action={action}
      method="GET"
      className="flex w-full items-center gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm transition-shadow focus-within:border-brand-600/50 focus-within:shadow-md"
    >
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <Input
          name="q"
          type="search"
          defaultValue={defaultValue}
          placeholder={placeholder}
          className="h-11 border-0 bg-transparent pl-9 shadow-none focus:ring-0"
        />
      </div>
      <Button type="submit" size="md" className="h-11 rounded-xl px-5">
        Search
      </Button>
    </form>
  );
}
