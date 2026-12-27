"use client";

import MasterContextSelector from "./master-context-selector";
import Image from "next/image";
import { useEffect, useState } from "react";
import CommercialHandoffsSection from "./commercial-handoffs-section";
import ClientsSection from "./clients-section";
import SessionsSection from "./sessions-section";
import FinanceiroSection from "./financeiro-section";
import ContractsSection from "./contracts-section";
import ProductsSection from "./products-section";
import InfrastructureSection from "./infrastructure-section";
import AISection from "./ai-section";
import {useChatbotQueue} from "../components/use-chatbot-queue";
import ChatbotsSection from "./chatbots-section";
import AlertsCard from "./components/cards/alerts-card";
import MetricCard from "./components/cards/metric-card";
import ModulesCard from "./components/cards/modules-card";
import RecentClients from "./components/cards/recent-clients";
import RevenueChart from "./components/cards/revenue-chart";
import SegmentsCard from "./components/cards/segments-card";
import {
  alertasRoot,
  metricasRoot,
  modulosMaisVendidos,
  navegacaoRoot,
  receitaMensal,
  segmentos,
  ultimosClientes,
} from "./dashboard-data";

export default function AdminDashboard({allowSimulation=false,initialSection="Visão executiva",viewerName="Nome pendente"}={}) {
  const [secao, setSectionState] = useState(initialSection);
  function setSecao(item){setSectionState(item);window.history.replaceState(null,'',item==='Sessões'?'/admin/sessoes':'/admin');}
  const [menuAberto, setMenuAberto] = useState(false);
  const [novoClienteRequest, setNovoClienteRequest] = useState(0);

  const queue=useChatbotQueue("/api/admin/chatbots/conversations");
  const [queueRequest,setQueueRequest]=useState(null);
  const [commercialCount,setCommercialCount]=useState(null);
  useEffect(()=>{let active=true;async function refresh(){try{const r=await fetch('/api/admin/commercial-handoffs',{cache:'no-store'});const d=r.ok?await r.json():null;if(active)setCommercialCount(d?.newCount??null);}catch{if(active)setCommercialCount(null);}}refresh();const t=setInterval(refresh,30000);return()=>{active=false;clearInterval(t);};},[]);
  return (
    <main className="root2-layout">
      <aside className={`root2-sidebar ${menuAberto ? "is-open" : ""}`}>
        <div className="root2-brand">
          <Image
            src="/branding/plenium-symbol.png"
            width={54}
            height={54}
            alt="PLENIUM"
            priority
          />
          <div>
            <strong>PLENIUM</strong>
            <span>Ecossistema de Soluções · ROOT</span>
          </div>
        </div>

        <div className="root2-root-badge">
          <span>ROOT</span>
          <div>
            <strong>Fundador</strong>
            <small>Acesso total ao ecossistema</small>
          </div>
        </div>

        <nav>
          {navegacaoRoot.map((item) => (
            <button
              type="button"
              key={item}
              className={item === secao ? "is-active" : ""}
              onClick={() => {
                if(item==="PLENIUM Chatbots")setQueueRequest(queue?.waiting>0?{org:queue.first_waiting_org,key:Date.now()}:null);
                setSecao(item);
                setMenuAberto(false);
              }}
            >
              <span aria-hidden="true">•</span>
              {item}
              {item === "PLENIUM Chatbots" && queue?.waiting>0 && (
                <span className="root2-commercial-count" aria-label={`${queue.waiting} aguardando atendente`}>{queue.waiting}</span>
              )}
              {item === "Solicitações comerciais" && commercialCount > 0 && (
                <span className="root2-commercial-count" aria-label={`${commercialCount} novas solicitações`}>{commercialCount}</span>
              )}
            </button>
          ))}
        </nav>

        <footer>
          <span className="root2-online-dot" />
          <div>
            <strong>Serviços disponíveis</strong>
            <small>Disponibilidade atual: 99,98%</small>
          </div>
        </footer>
      </aside>

      <section className="root2-main">
        <header className="root2-topbar">
          <div className="root2-topbar-title">
            <button
              type="button"
              className="root2-menu-button"
              onClick={() => setMenuAberto((valor) => !valor)}
            >
              ☰
            </button>
            <div>
              <p>ECOSSISTEMA INTELIGENTE DE GESTÃO OPERACIONAL</p>
              <h1>{secao}</h1>
            </div>
          </div>

          <div className="root2-user-area">
            <MasterContextSelector />
            <button className="root2-alert-button" onClick={()=>setSecao("Sessões")}>Sessões</button>
            <button type="button" className="root2-alert-button" onClick={async()=>{const r=await fetch("/api/auth/logout?scope=admin",{method:"POST"});if(r.ok) window.location.href="/login";}}>Sair</button>
            <button type="button" className="root2-alert-button" onClick={()=>setSecao("Solicitações comerciais")} title="Solicitações comerciais"><span>{commercialCount??"—"}</span> Comercial</button>
            <button
              type="button"
              className="root2-alert-button"
              onClick={() => setSecao("Infraestrutura")}
              title="Abrir alertas de infraestrutura"
            >
              <span>4</span>
              Alertas
            </button>
            <button type="button" className="root2-user-button">
              <span>{viewerName.split(/\s+/).slice(0,2).map(word=>word[0]).join("").toUpperCase()}</span>
              <div>
                <strong>{viewerName}</strong>
                <small>PLENIUM ROOT</small>
              </div>
            </button>
          </div>
        </header>

        <div className="root2-content">
          {secao === "Visão executiva" ? (
            <>
              <section className="root2-hero">
                <div>
                  <span>CENTRO DE INTELIGÊNCIA ROOT</span>
                  <h2>Decisões executivas em uma única visão.</h2>
                  <p>
                    Acompanhe desempenho comercial, receita, segmentos,
                    módulos, contratos e alertas operacionais do ecossistema.
                  </p>
                </div>

                <div>
                  <button type="button" className="root2-button secondary">
                    Exportar relatório
                  </button>
                  <button
                    type="button"
                    className="root2-button primary"
                    onClick={() => {
                      setSecao("Clientes");
                      setNovoClienteRequest((value) => value + 1);
                    }}
                  >
                    + Novo cliente
                  </button>
                </div>
              </section>

              <section className="root2-metrics-grid">
                {metricasRoot.map((metrica) => (
                  <MetricCard key={metrica.id} metrica={metrica} />
                ))}
              </section>

              <section className="root2-grid-large">
                <RevenueChart dados={receitaMensal} />
                <SegmentsCard segmentos={segmentos} />
              </section>

              <section className="root2-grid-small">
                <ModulesCard modulos={modulosMaisVendidos} />
                <AlertsCard alertas={alertasRoot} />
              </section>

              <RecentClients clientes={ultimosClientes} />
            </>
          ) : secao === "Solicitações comerciais" ? (
            <CommercialHandoffsSection onCountChange={setCommercialCount} />
          ) : secao === "Clientes" ? (
            <ClientsSection openRequest={novoClienteRequest} />
          ) : secao === "Sessões" ? (
            <SessionsSection />
          ) : secao === "Financeiro" ? (
            <FinanceiroSection />
          ) : secao === "Contratos" ? (
            <ContractsSection />
          ) : secao === "Planos e módulos" ? (
            <ProductsSection />
          ) : secao === "Infraestrutura" ? (
            <InfrastructureSection />
          ) : secao === "PLENIUM AI" ? (
            <AISection />
          ) : secao === "PLENIUM Chatbots" ? (
            <ChatbotsSection allowSimulation={allowSimulation} key={queueRequest?.key||"default"} queueOrganization={queueRequest?.org}/>
          ) : (
            <section className="root2-placeholder">
              <span>PLENIUM FOUNDATION 1.7</span>
              <h2>{secao}</h2>
              <p>
                A navegação está preparada. Esta área será conectada ao núcleo
                persistente nas próximas sprints.
              </p>
              <button type="button" className="root2-button primary">
                Iniciar configuração
              </button>
            </section>
          )}
        </div>
      </section>
    </main>
  );
}
