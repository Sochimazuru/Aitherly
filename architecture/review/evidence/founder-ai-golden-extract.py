import sys, json, importlib.util, os, hashlib
root=sys.argv[1]
def load(folder,name):
    p=os.path.join(root,"skills",folder,name+".py"); s=importlib.util.spec_from_file_location(name,p); m=importlib.util.module_from_spec(s); s.loader.exec_module(m); return m
ue=load("founder-cfo","unit_economics"); vw=load("founder-pricing","van_westendorp"); pn=load("founder-consumer","panel")
spec=json.load(open(os.path.join(root,"skills/founder-cfo/example.json")))
a=ue.analyse(spec)
out={"unit_economics.example":{k:a[k] for k in ("contribution","margin_at_plan","breakeven_per_day","year1_revenue","year1_profit","startup","payback_month","cash_needed","flags")},
     "unit_economics.sensitivity":ue.sensitivity(spec)}
rows=[]
n=40
for i in range(n):
    k=i/float(n-1); rows.append((2.5+k,4.0+k,6.0+1.5*k,7.5+2*k))
out["van_westendorp.test_rows40"]=vw.analyse(rows)["points"]
cust=json.load(open(os.path.join(root,"skills/founder-consumer/customer.example.json")))
cards=pn.deal(cust,100,7)
out["panel.deal(seed=7,n=100).sha256"]=hashlib.sha256(json.dumps(cards,sort_keys=True).encode()).hexdigest()
out["panel.deal(seed=7).first_card"]=cards[0]
print(json.dumps(out,indent=1,default=str))
