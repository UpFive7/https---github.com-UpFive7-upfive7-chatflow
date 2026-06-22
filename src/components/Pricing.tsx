import React from "react";

const plans = [
  {
    name: "Starter",
    price: "R$ 49",
    features: ["Até 100 leads", "Integração WhatsApp", "Suporte por e‑mail"],
  },
  {
    name: "Pro",
    price: "R$ 149",
    features: [
      "Leads ilimitados",
      "Automação avançada",
      "Relatórios personalizáveis",
      "Suporte por chat",
    ],
  },
  {
    name: "Enterprise",
    price: "Sob consulta",
    features: [
      "Tudo no Pro",
      "Consultoria dedicada",
      "Integrações customizadas",
      "SLAs de disponibilidade",
    ],
  },
];

export default function Pricing() {
  return (
    <section className="bg-white py-16" id="pricing">
      <div className="max-w-6xl mx-auto text-center">
        <h2 className="text-3xl font-bold mb-8">Planos & Preços</h2>
        <div className="grid gap-8 md:grid-cols-3">
          {plans.map((plan) => (
            <div
              key={plan.name}
              className="rounded-xl border border-gray-200 p-6 shadow-sm hover:shadow-lg transition-shadow"
            >
              <h3 className="text-xl font-semibold text-indigo-700 mb-2">
                {plan.name}
              </h3>
              <p className="text-4xl font-bold mb-4">{plan.price}</p>
              <ul className="text-left mb-6 space-y-2">
                {plan.features.map((f) => (
                  <li key={f}>• {f}</li>
                ))}
              </ul>
              <button className="w-full rounded-full bg-gradient-to-r from-pink-500 to-indigo-500 text-white py-2 hover:scale-105 transition-transform">
                Escolher {plan.name}
              </button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
