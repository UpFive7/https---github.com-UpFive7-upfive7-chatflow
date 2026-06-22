import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/home")({
  component: HomePage,
});

function HomePage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-100 via-purple-50 to-pink-100 font-sans text-gray-800">
      {/* Hero Section */}
      <section className="flex flex-col items-center justify-center py-20 text-center backdrop-blur-sm">
        <h1 className="text-5xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-indigo-600 to-pink-600">
          Transforme seu negócio com nossa solução
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-gray-700">
          Descubra todas as funcionalidades que impulsionam sua equipe, aumentam a produtividade e convertem leads em clientes.
        </p>
        <a
          href="https://example.com/signup"
          className="mt-8 inline-block rounded-full bg-gradient-to-r from-pink-500 to-indigo-500 px-8 py-3 text-sm font-medium text-white shadow-lg transition-transform hover:scale-105"
        >
          Experimente Gratuitamente
        </a>
      </section>

      {/* Features Section */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-8 p-8">
        {features.map((f, i) => (
          <div key={i} className="rounded-xl bg-white bg-opacity-80 p-6 shadow-md backdrop-blur-sm hover:shadow-lg transition-shadow">
            <h3 className="text-xl font-semibold text-indigo-700">{f.title}</h3>
            <p className="mt-2 text-gray-600">{f.description}</p>
          </div>
        ))}
      </section>

      {/* Test Panel */}
      <section className="my-12 flex flex-col items-center">
        <h2 className="text-2xl font-bold text-gray-800">Painel de Teste</h2>
        <TestPanel />
      </section>
    </div>
  );
}

const features = [
  { title: "Integração WhatsApp", description: "Comunicação direta com clientes via WhatsApp Business API." },
  { title: "Gestão de Leads", description: "Capture, qualifique e acompanhe leads em tempo real." },
  { title: "Relatórios Dinâmicos", description: "Painéis visuais e exportação de métricas de performance." },
];

function TestPanel() {
  const [count, setCount] = React.useState(0);
  return (
    <div className="mt-4 rounded-lg bg-white p-6 shadow-md">
      <p className="mb-4">Clique no botão abaixo para simular uma ação.</p>
      <button
        onClick={() => setCount((c) => c + 1)}
        className="rounded-full bg-indigo-600 px-5 py-2 text-white hover:bg-indigo-700 transition"
      >
        Incrementar ({count})
      </button>
    </div>
  );
}
