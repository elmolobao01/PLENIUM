import os
from playwright.sync_api import sync_playwright
import datetime
def api(r):
 b=r.request.post_data_json
 op=b['op']
 terms=dict(name='Pousada Teste',today='2026-12-26',minStay=1,maxStay=30,categories=[dict(name='Luxo',capacity=2)],services=[],direct=True,card=True,label='Duplo')
 q=dict(arrival='2026-12-27',departure='2026-12-28',entry='2026-12-27T14:00:00Z',exit='2026-12-28T11:00:00Z',total=160,nights=[],extras=[],ticket={},label='Duplo')
 value=dict(state='holding' if op=='hold' else 'pending',terms=terms,quote=q,expires='2099-01-01T00:00:00Z',pay=None if op=='hold' else dict(payload='000201010211',amount=80,reported=op=='report'))
 if op=='open': value=terms
 if op=='calendar':value={'days':['free']*7}
 if op=='search':value={'offers':[q],'state':'free'}
 if op=='submit':assert b['fraction']==50 and b['mode']=='pix'
 r.fulfill(json=value)
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
 for width in (390,1366):
  t=browser.new_page(viewport=dict(width=width,height=850));t.set_default_timeout(4500)
  t.on('pageerror',lambda e: print('error',e))
  t.route('**/api/reservas/teste',api)
  t.goto('http://127.0.0.1:3201/reservas/teste')
  def click(x):t.get_by_role('button',name=x,exact=True).click()
  click('27');click('28');click('Consultar tarifas');click('Selecionar Duplo')
  for l,v in [('Nome completo','Teste Simulado'),('CPF','52998224725'),('E-mail','teste@example.org'),('WhatsApp com DDD','71999999999')]:t.get_by_label(l).fill(v)
  t.get_by_label('Aceito as condições').check();click('Solicitar reserva')
  t.get_by_alt_text('QR Code',exact=True).wait_for()
  assert t.evaluate('document.body.scrollWidth<=innerWidth')
  click('Já realizei o pagamento')
  t.get_by_text('Recebimento em conferência').wait_for()
  print('browser OK',width)
  t.close()
 browser.close()
