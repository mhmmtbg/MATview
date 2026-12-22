const {T,done}=require('./t_mllang.js');
const PT=`classdef Pt
 properties
  x = 0
  y = 0
 end
 properties (Dependent)
  r
 end
 properties (Constant)
  ORIGIN = 5
 end
 methods
  function o=Pt(x,y)
   if nargin>0, o.x=x; o.y=y; end
  end
  function v=get.r(o), v=hypot(o.x,o.y); end
  function o=set.x(o,v)
   if v<0, error("Pt:neg","neg"); end
   o.x=v;
  end
  function o=move(o,d), o.x=o.x+d; end
  function c=plus(a,b), c=Pt(a.x+b.x,a.y+b.y); end
  function t=eq(a,b), t=a.x==b.x; end
 end
 methods (Static)
  function p=unit(), p=Pt(1,1); end
 end
end
`;
T('cls basic',PT+'p=Pt(3,4); disp(p.r); disp(p.x)','5 3');
T('cls value sem',PT+'p=Pt(3,4); q=p; q.x=9; disp([p.x q.x]); q=q.move(1); disp(q.x); r=move(q,2); disp(r.x)','3 9 10 12');
T('cls const static',PT+'disp(Pt.ORIGIN); u=Pt.unit(); disp(u.x); disp(Pt.unit().y)','5 1 1');
T('cls setter err',PT+'p=Pt; try, p.x=-1; catch e, disp(e.identifier); end','Pt:neg');
T('cls ops',PT+'a=Pt(1,2)+Pt(3,4); disp(a.y); disp(Pt(1,2)==Pt(1,9)); disp(class(a)); disp(isa(a,"Pt"))','6 1 Pt 1');
T('cls array',PT+'a=[Pt(1,1) Pt(2,2) Pt(3,3)]; disp(numel(a)); disp([a.x]); a(2).x=7; disp(a(2).x); b=a(2:3); disp(size(b)); a(end+1)=Pt(8,8); disp(numel(a))','3 1 2 3 7 1 2 4');
T('cls array grow',PT+'for k=1:3, q(k)=Pt(k,k); end; disp(sum([q.x])); s=0; for e=q, s=s+e.y; end; disp(s); disp(arrayfun(@(z) z.x*2,q))','6 6 2 4 6');
T('cls disp',PT+'p=Pt(1,2)','p = Pt with properties: x: 1 y: 2 r: 2.2361 ORIGIN: 5');
T('cls elem assign',PT+'p=Pt([1 2 3],0); p.x(2)=9; disp(p.x); q=p; q.x(1)=5; disp(p.x(1))','1 9 3 1');
const H=`classdef Acc < handle
 properties (SetAccess=private)
  bal = 0
  log = {}
 end
 properties
  data = []
 end
 events
  Low
 end
 methods
  function o=Acc(b)
   if nargin, o.bal=b; end
  end
  function dep(o,v)
   o.bal=o.bal+v; o.log{end+1}=v;
  end
  function wd(o,v)
   o.bal=o.bal-v;
   if o.bal<0, notify(o,'Low'); end
  end
 end
 methods (Access=private)
  function sec(o), disp("s"); end
 end
end
classdef Sav < Acc
 properties
  rate = 0.1
 end
 methods
  function o=Sav(b,r)
   o@Acc(b);
   o.rate=r;
  end
  function dep(o,v)
   dep@Acc(o,v*2);
  end
 end
end
`;
T('handle',H+'a=Acc(5); b=a; b.dep(3); disp(a.bal); disp(a==b); disp(numel(a.log)); disp(isvalid(a))','8 1 1 1');
T('handle private',H+'a=Acc; try, a.bal=3; catch e, disp(e.identifier); end; try, a.sec(); catch e, disp(e.identifier); end','MATLAB:class:GetProhibited MATLAB:class:MethodRestricted');
T('inherit',H+'s=Sav(10,0.5); s.dep(5); disp(s.bal); disp(isa(s,"Acc")); disp(isa(s,"handle")); disp(s.rate)','20 1 1 0.5000');
T('events',H+'a=Acc(1); l=addlistener(a,"Low",@(src,ev) disp(ev.EventName)); a.wd(5); a.addlistener("Low",@(s,e) disp(s.bal)); a.wd(1); delete(l); a.wd(1)','Low Low -5 -6');
T('handle data',H+'a=Acc; for i=1:5, a.data(end+1)=i; end; x=a.data; x(1)=99; disp(a.data)','1 2 3 4 5');
T('delete',H+'a=Acc; delete(a); disp(isvalid(a)); try, a.bal; catch e, disp("err"); end','0 err');
T('handle in fn',H+'function f(q)\n q.dep(1);\nend\na=Acc; f(a); f(a); disp(a.bal)','2');
T('bound handle',H+'a=Acc; g=@a.dep; g(4); f=@() a.bal; disp(f())','4');
T('enum','classdef Col\n enumeration\n  Red, Green\n  Blue\n end\n methods\n  function t=isRed(o), t=o==Col.Red; end\n end\nend\nc=Col.Red; disp(c.isRed()); disp(c==Col.Blue); disp(char(Col.Green)); switch c, case Col.Blue, disp("b"), case Col.Red, disp("r"), end; disp(string(c)); c','1 0 Green r Red c = Col enumeration Red');
T('enum val','classdef Lvl < uint8\n enumeration\n  Lo (1)\n  Hi (5)\n end\nend\ndisp(double(Lvl.Hi)); disp(Lvl.Hi>Lvl.Lo); disp(uint8(Lvl.Lo)+1)','5 1 2');
T('enum args','classdef P\n properties\n  m\n end\n methods\n  function o=P(m), o.m=m; end\n end\n enumeration\n  E (5.97)\n  M (0.6)\n end\nend\ndisp(P.E.m)','5.9700');
T('abstract','classdef (Abstract) Sh\n methods (Abstract)\n  a=area(o)\n end\n methods\n  function show(o), fprintf("%g\\n",o.area()); end\n end\nend\nclassdef Sq < Sh\n properties\n  s\n end\n methods\n  function o=Sq(s), o.s=s; end\n  function a=area(o), a=o.s^2; end\n end\nend\nq=Sq(3); q.show(); try, Sh(); catch e, disp(e.identifier); end','9 MATLAB:class:abstract');
T('typed props','classdef TT\n properties\n  a (1,1) double {mustBePositive} = 3\n  n (1,1) string = "z"\n end\nend\nt=TT; t.a=int8(5); disp(class(t.a)); t.n=\'q\'; disp(class(t.n)); try, t.a=-1; catch e, disp(e.identifier); end; try, t.a=[1 2]; catch e, disp(e.identifier); end','double string MATLAB:validators:mustBePositive MATLAB:validation:IncompatibleSize');
T('custom disp','classdef D\n methods\n  function disp(o), fprintf("ozel\\n"); end\n end\nend\nd=D','d = ozel');
T('copyable','classdef C < matlab.mixin.Copyable\n properties\n  v = 1\n end\nend\na=C; b=copy(a); b.v=5; disp([a.v b.v])','1 5');
T('postset','classdef Q < handle\n properties (SetObservable)\n  v = 1\n end\nend\nq=Q; addlistener(q,"v","PostSet",@(s,e) disp(e.AffectedObject.v)); q.v=7;','7');
T('nested obj','classdef N\n properties\n  s = struct("a",1)\n  c = {}\n end\nend\nn=N; n.s.a=5; n.s.b.c=6; n.c{3}=2; disp(n.s.b.c); disp(numel(n.c)); m=N; disp(m.s.a)','6 3 1');
T('localfn in cls','classdef L\n methods\n  function r=go(o), r=hlp(3); end\n end\nend\nfunction y=hlp(x), y=x*2; end\nl=L; disp(l.go())','6');
T('meta','classdef M1\n properties\n  a\n end\nend\nm=?M1; disp(m.Name); disp(isprop(M1,"a")); disp(ismethod(M1,"q"))','M1 1 0');
T('cls in struct/cell',PT+'s.p=Pt(1,2); s.p.x=5; disp(s.p.x); c={Pt(3,3)}; c{1}.x=8; disp(c{1}.x); disp(c{1}.move(1).x)','5 8 9');
T('isequal obj',PT+'disp(isequal(Pt(1,2),Pt(1,2))); disp(isequal(Pt(1,2),Pt(1,3)))','1 0');
T('obj cellfun',PT+'c={Pt(1,1),Pt(2,2)}; disp(cellfun(@(p) p.x,c)); r=arrayfun(@(k) Pt(k,k),1:3); disp(class(r)); disp(numel(r))','1 2 Pt 3');
done();
