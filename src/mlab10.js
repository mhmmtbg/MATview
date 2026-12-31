/* ===== MATLAB yorumlayıcısı — 10: MATLAB diliyle yazılmış işlev kitaplığı (ilk kullanımda ayrıştırılır; hata ayıklayıcı bu işlevlere girmez) ===== */
(function (ML) {
  'use strict';
  const B = ML.builtins, LIB = {};
  LIB.num = String.raw`
function varargout = cart2pol(x,y,z)
r = hypot(x,y); t = atan2(y,x); varargout = {t,r}; if nargin>2, varargout{3}=z; end
end
function varargout = pol2cart(t,r,z)
varargout = {r.*cos(t), r.*sin(t)}; if nargin>2, varargout{3}=z; end
end
function [az,el,r] = cart2sph(x,y,z)
h = hypot(x,y); r = hypot(h,z); el = atan2(z,h); az = atan2(y,x);
end
function [x,y,z] = sph2cart(az,el,r)
z = r.*sin(el); c = r.*cos(el); x = c.*cos(az); y = c.*sin(az);
end
function H = hilb(n)
[j,i] = meshgrid(1:n,1:n); H = 1./(i+j-1);
end
function H = invhilb(n)
H = round(inv(hilb(n)));
end
function P = pascal(n)
P = ones(n); for i=2:n, for j=2:n, P(i,j)=P(i-1,j)+P(i,j-1); end, end
end
function H = hadamard(n)
e = round(log2(n)); if 2^e~=n, error('hadamard: n ikinin kuvveti olmalı.'); end
H = 1; for k=1:e, H = [H H; H -H]; end
end
function W = wilkinson(n)
m = (n-1)/2; W = diag(abs(-m:m)) + diag(ones(n-1,1),1) + diag(ones(n-1,1),-1);
end
function A = rosser()
A = [611 196 -192 407 -8 -52 -49 29;196 899 113 -192 -71 -43 -8 -44;-192 113 899 196 61 49 8 52;407 -192 196 611 8 44 59 -23;-8 -71 61 8 411 -599 208 208;-52 -43 49 44 -599 411 208 208;-49 -8 8 59 208 208 99 -911;29 -44 52 -23 208 208 -911 99];
end
function A = polyarea(x,y)
if size(x,1)==1, x=x(:); y=y(:); end
A = abs(sum(x.*circshift(y,-1,1) - circshift(x,-1,1).*y))/2;
end
function [in,on] = inpolygon(xq,yq,xv,yv)
in = false(size(xq)); on = in; xv = xv(:); yv = yv(:); n = numel(xv);
if xv(1)~=xv(end) || yv(1)~=yv(end), xv(end+1)=xv(1); yv(end+1)=yv(1); n=n+1; end
for k=1:n-1
  x1=xv(k); y1=yv(k); x2=xv(k+1); y2=yv(k+1);
  c = (x2-x1)*(yq-y1) - (y2-y1)*(xq-x1);
  on = on | (abs(c) <= 1e-12*max(1,abs(x2-x1)+abs(y2-y1)) & xq>=min(x1,x2) & xq<=max(x1,x2) & yq>=min(y1,y2) & yq<=max(y1,y2));
  if y1~=y2, t = ((y1>yq) ~= (y2>yq)) & (xq < (x2-x1)*(yq-y1)/(y2-y1)+x1); in = xor(in,t); end
end
in = in | on;
end
function k = convhull(x,y)
if nargin<2, y = x(:,2); x = x(:,1); end
x = x(:); y = y(:); n = numel(x); [~,p] = sortrows([x y]); h = zeros(2*n,1); m = 0;
for i=1:n, while m>=2 && cr2(x,y,h(m-1),h(m),p(i))<=0, m=m-1; end, m=m+1; h(m)=p(i); end
t = m+1; for i=n-1:-1:1, while m>=t && cr2(x,y,h(m-1),h(m),p(i))<=0, m=m-1; end, m=m+1; h(m)=p(i); end
k = h(1:m);
end
function c = cr2(x,y,a,b,d)
c = (x(b)-x(a))*(y(d)-y(a)) - (y(b)-y(a))*(x(d)-x(a));
end
function [R,jb] = rref(A,tol)
[m,n] = size(A); if nargin<2, tol = max(m,n)*eps*norm(A,inf); end
i=1; j=1; jb=[];
while i<=m && j<=n
  [p,k] = max(abs(A(i:m,j))); k = k+i-1;
  if p<=tol, A(i:m,j)=0; j=j+1;
  else, jb(end+1)=j; A([i k],j:n)=A([k i],j:n); A(i,j:n)=A(i,j:n)/A(i,j); for q=[1:i-1 i+1:m], A(q,j:n)=A(q,j:n)-A(q,j)*A(i,j:n); end, i=i+1; j=j+1; end
end
R = A;
end
function X = sylvester(A,B,C)
n = size(A,1); m = size(B,1); X = reshape((kron(eye(m),A)+kron(B.',eye(n)))\C(:),n,m);
end
function X = lyap(A,Q,C)
if nargin<3, X = sylvester(A,A',-Q); X = (X+X')/2; else, X = sylvester(A,Q,-C); end
end
function X = dlyap(A,Q)
n = size(A,1); X = reshape((eye(n^2)-kron(conj(A),A))\Q(:),n,n); X = (X+X')/2;
end
function X = sqrtm(A)
if isequal(A,A'), [V,D] = eig(A); X = V*diag(sqrt(diag(D)))*V'; return, end
[V,D] = eig(A); if rcond(V)>1e-12, X = V*diag(sqrt(diag(D)))/V; else
Y=A; Z=eye(size(A)); for k=1:100, Yn=(Y+inv(Z))/2; Z=(Z+inv(Y))/2; if norm(Yn-Y,1)<=1e-15*norm(Yn,1), Y=Yn; break, end, Y=Yn; end, X=Y; end
if isreal(A) && max(abs(imag(X(:))))<=1e-10*max(abs(X(:))), X = real(X); end
end
function X = logm(A)
[V,D] = eig(A); if rcond(V)>1e-12, X = V*diag(log(diag(D)))/V; else, k=0; while norm(A-eye(size(A)),1)>0.1, A=sqrtm(A); k=k+1; end
E=A-eye(size(A)); X=zeros(size(A)); P=E; for j=1:40, X=X-(-1)^j*P/j; P=P*E; end, X=X*2^k; end
if isreal(A) && max(abs(imag(X(:))))<=1e-10*max(1e-300,max(abs(X(:)))), X = real(X); end
end
function X = funm(A,f)
[V,D] = eig(A); X = V*diag(f(diag(D)))/V; if max(abs(imag(X(:))))<1e-10*max(abs(X(:))), X=real(X); end
end
function r = rcond(A)
if isempty(A), r = Inf; return, end
if any(~isfinite(A(:))), r = NaN; return, end
if det(A)==0, r = 0; else, r = 1/(norm(A,1)*norm(inv(A),1)); end
end
function c = condest(A)
c = norm(A,1)*norm(inv(A),1);
end
function n = normest(A)
n = norm(A);
end
function n = vecnorm(A,p,dim)
if nargin<2 || isempty(p), p = 2; end
if nargin<3, dim = find(size(A)~=1,1); if isempty(dim), dim=1; end, end
if isinf(p), n = max(abs(A),[],dim); elseif p==1, n = sum(abs(A),dim); else, n = sum(abs(A).^p,dim).^(1/p); end
end
function x = linsolve(A,b,varargin)
x = A\b;
end
function x = lscov(A,b,w)
if nargin<3, x = A\b; else, if isvector(w), s=sqrt(w(:)); x=(A.*s)\(b.*s); else, R=chol(w); x=(R'\A)\(R'\b); end, end
end
function x = lsqminnorm(A,b)
x = pinv(A)*b;
end
function t = subspace(A,B)
t = asin(min(1,norm(orth(B)-orth(A)*(orth(A)'*orth(B)))));
end
function [x,flag,rr,it] = pcg(A,b,tol,maxit,varargin)
if nargin<3||isempty(tol), tol=1e-6; end, if nargin<4||isempty(maxit), maxit=min(numel(b),20); end
if isa(A,'function_handle'), f=A; else, f=@(v)A*v; end
x=zeros(size(b)); r=b; p=r; rs=r'*r; flag=1; it=0; nb=norm(b); for it=1:maxit, q=f(p); a=rs/(p'*q); x=x+a*p; r=r-a*q; rn=r'*r; if sqrt(rn)<=tol*nb, flag=0; break, end, p=r+rn/rs*p; rs=rn; end, rr=norm(r)/nb;
end
function x = gmres(A,b,varargin)
x = A\b;
end
function x = bicgstab(A,b,varargin)
x = A\b;
end
function L = del2(U,varargin)
h=1; if nargin>1, h=varargin{1}; end
if isvector(U), L = gradient(gradient(U,h),h)/4; L(1)=2*L(2)-L(3); L(end)=2*L(end-1)-L(end-2); return, end
[m,n]=size(U); a=zeros(m,n); b=a; a(2:m-1,:)=(U(3:m,:)-2*U(2:m-1,:)+U(1:m-2,:))/h^2; a(1,:)=2*a(2,:)-a(3,:); a(m,:)=2*a(m-1,:)-a(m-2,:);
b(:,2:n-1)=(U(:,3:n)-2*U(:,2:n-1)+U(:,1:n-2))/h^2; b(:,1)=2*b(:,2)-b(:,3); b(:,n)=2*b(:,n-1)-b(:,n-2); L=(a+b)/4;
end
function y = polyvalm(p,A)
y = zeros(size(A)); for k=1:numel(p), y = y*A + p(k)*eye(size(A)); end
end
function q = quadgk(f,a,b,varargin)
q = integral(f,a,b);
end
function q = quadl(f,a,b,varargin)
q = integral(f,a,b);
end
function q = integral2(f,xa,xb,ya,yb,varargin)
if ~isa(ya,'function_handle'), y0=ya; ya=@(x)y0; end
if ~isa(yb,'function_handle'), y1=yb; yb=@(x)y1; end
[t,w] = gl(32); q0=NaN; for n=[1 2 4 8 16], q=0; e=linspace(xa,xb,n+1); for i=1:n, X=(e(i+1)+e(i))/2+(e(i+1)-e(i))/2*t; for k=1:numel(t), c=ya(X(k)); d=yb(X(k)); s=0; g=linspace(c,d,n+1); for j=1:n, Y=(g(j+1)+g(j))/2+(g(j+1)-g(j))/2*t; v=f(X(k)*ones(size(Y)),Y); s=s+(g(j+1)-g(j))/2*sum(w.*v); end, q=q+(e(i+1)-e(i))/2*w(k)*s; end, end
if abs(q-q0)<=max(1e-10,1e-6*abs(q)), break, end, q0=q; end
end
function q = quad2d(f,a,b,c,d,varargin)
q = integral2(f,a,b,c,d);
end
function q = integral3(f,xa,xb,ya,yb,za,zb,varargin)
if ~isa(ya,'function_handle'), ya=@(x)ya; end
if ~isa(yb,'function_handle'), yb=@(x)yb; end
if ~isa(za,'function_handle'), za=@(x,y)za; end
if ~isa(zb,'function_handle'), zb=@(x,y)zb; end
q = integral(@(x)arrayfun(@(u)integral(@(y)arrayfun(@(v)integral(@(z)f(u*ones(size(z)),v*ones(size(z)),z),za(u,v),zb(u,v)),y),ya(u),yb(u)),x),xa,xb);
end
function q = triplequad(f,a,b,c,d,e,g,varargin)
q = integral3(f,a,b,c,d,e,g);
end
function [x,w] = gl(n)
b = (1:n-1)./sqrt(4*(1:n-1).^2-1); [V,D] = eig(diag(b,1)+diag(b,-1)); [x,i]=sort(diag(D)'); w = 2*V(1,i).^2;
end
function [K,E] = ellipke(m,varargin)
K=zeros(size(m)); E=K; for i=1:numel(m), a=1; g=sqrt(1-m(i)); c=sqrt(m(i)); s=c^2/2; p=1; while abs(c)>eps && g>0, t=(a+g)/2; c=(a-g)/2; g=sqrt(a*g); a=t; s=s+p*c^2; p=p*2; end
if m(i)==1, K(i)=Inf; E(i)=1; else, K(i)=pi/(2*a); E(i)=K(i)*(1-s); end, end
end
function [sn,cn,dn] = ellipj(u,m,varargin)
sn=zeros(size(u)); cn=sn; dn=sn; if isscalar(m), m=m*ones(size(u)); end
for i=1:numel(u), k=m(i); if k==1, sn(i)=tanh(u(i)); cn(i)=sech(u(i)); dn(i)=cn(i); continue, end
a=1; b=sqrt(1-k); c=sqrt(k); A=a; C=c; while abs(c)>eps, t=(a+b)/2; c=(a-b)/2; b=sqrt(a*b); a=t; A(end+1)=a; C(end+1)=c; end
n=numel(A); ph=2^(n-1)*a*u(i); for j=n:-1:2, ph=(ph+asin(C(j)*sin(ph)/A(j)))/2; end
sn(i)=sin(ph); cn(i)=cos(ph); dn(i)=sqrt(1-k*sn(i)^2); end
end
function P = legendre(n,x,nrm)
x=x(:).'; P=zeros(n+1,numel(x)); for m=0:n
  pmm=(-1)^m*prod(1:2:2*m-1)*(1-x.^2).^(m/2); if n==m, P(m+1,:)=pmm; else, p1=x.*(2*m+1).*pmm; for l=m+2:n, p2=((2*l-1)*x.*p1-(l+m-1)*pmm)/(l-m); pmm=p1; p1=p2; end, P(m+1,:)=p1; end
  if nargin>2 && strcmp(nrm,'norm'), P(m+1,:)=(-1)^m*sqrt((n+0.5)*factorial(n-m)/factorial(n+m))*P(m+1,:); end
  if nargin>2 && strcmp(nrm,'sch') && m>0, P(m+1,:)=(-1)^m*sqrt(2*factorial(n-m)/factorial(n+m))*P(m+1,:); end
end
end
function y = interpft(x,ny)
t = isrow(x); x=x(:); m=numel(x); a=fft(x); n=ceil((m+1)/2); b=[a(1:n);zeros(ny-m,1);a(n+1:m)]; if mod(m,2)==0, b(n)=b(n)/2; b(n+ny-m)=b(n); end
y=ifft(b)*ny/m; if isreal(x), y=real(y); end, if t, y=y.'; end
end
function [n,d] = rat(x,tol)
if nargin<2, tol=1e-6*norm(x(isfinite(x)),1); end
n=zeros(size(x)); d=n; for i=1:numel(x), a=x(i); C=[1 0;0 1]; k=0; while true, k=k+1; q=round(a); f=a-q; C=[C*[q;1] C(:,1)]; if f==0 || abs(x(i)-C(1,1)/C(2,1))<=max(tol,eps(x(i))) || k>30, break, end, a=1/f; end
s=sign(C(2,1)); if s==0, s=1; end, n(i)=C(1,1)*s; d(i)=C(2,1)*s; end
if nargout<2, n = strjoin(arrayfun(@(p,q)sprintf('%d/%d',p,q),n(:)',d(:)','UniformOutput',false),'  '); end
end
function s = rats(x)
s = rat(x);
end
function h = padarray(A,p,varargin)
v=0; dr='both'; for i=1:numel(varargin), q=varargin{i}; if ischar(q)&&any(strcmp(q,{'pre','post','both'})), dr=q; else, v=q; end, end
if numel(p)<2, p(2)=0; end
[m,n]=size(A); r1=p(1)*~strcmp(dr,'post'); c1=p(2)*~strcmp(dr,'post'); r2=p(1)*~strcmp(dr,'pre'); c2=p(2)*~strcmp(dr,'pre');
if ischar(v), I=(1-r1):(m+r2); J=(1-c1):(n+c2);
switch v, case 'replicate', I=min(max(I,1),m); J=min(max(J,1),n); case 'circular', I=mod(I-1,m)+1; J=mod(J-1,n)+1; case 'symmetric', I=mod(I-1,2*m)+1; I(I>m)=2*m+1-I(I>m); J=mod(J-1,2*n)+1; J(J>n)=2*n+1-J(J>n); end
h=A(I,J); else, h=v*ones(m+r1+r2,n+c1+c2); h(r1+(1:m),c1+(1:n))=A; end
end
function y = movfun(f,x,k,varargin)
if numel(k)==1, if mod(k,2), a=(k-1)/2; b=a; else, a=k/2; b=a-1; end, else, a=k(1); b=k(2); end
y=zeros(size(x)); if isvector(x), n=numel(x); for i=1:n, w=x(max(1,i-a):min(n,i+b)); y(i)=f(w(:)); end, else, for j=1:size(x,2), y(:,j)=movfun(f,x(:,j),k); end, end
end
function y = movmad(x,k,varargin)
y = movfun(@(w)median(abs(w-median(w))),x,k);
end
function y = movprod(x,k,varargin)
y = movfun(@prod,x,k);
end
function C = combinations(varargin)
n=nargin; g=cell(1,n); [g{n:-1:1}]=ndgrid(varargin{end:-1:1}); C=table(); for i=1:n, C.(sprintf('Var%d',i))=g{i}(:); end
end
function celldisp(c,name)
if nargin<2, name=inputname(1); if isempty(name), name='c'; end, end
for i=1:numel(c), if iscell(c{i}), celldisp(c{i},sprintf('%s{%d}',name,i)); else, fprintf('%s{%d} =\n\n',name,i); disp(c{i}); fprintf('\n'); end, end
end
function varargout = nthargout(n,varargin)
if isnumeric(varargin{1}), m=varargin{1}; f=varargin{2}; a=varargin(3:end); else, m=max(n); f=varargin{1}; a=varargin(2:end); end
if ischar(f), f=str2func(f); end, o=cell(1,m); [o{:}]=f(a{:}); if numel(n)==1, varargout={o{n}}; else, varargout={o(n)}; end
end
function Y = div(varargin)
Y = divergence(varargin{:});
end
function d = divergence(x,y,u,v)
if nargin==2, u=x; v=y; dx=1; dy=1; else, dx=x(1,2)-x(1,1); dy=y(2,1)-y(1,1); end
ux=gradient(u,dx,dy); [~,vy]=gradient(v,dx,dy); d=ux+vy;
end
function [cz,ca] = curl(x,y,u,v)
if nargin==2, u=x; v=y; dx=1; dy=1; else, dx=x(1,2)-x(1,1); dy=y(2,1)-y(1,1); end
[~,uy]=gradient(u,dx,dy); vx=gradient(v,dx,dy); cz=vx-uy; ca=cz/2;
end
function R = rotx(a)
c=cosd(a); s=sind(a); R=[1 0 0;0 c -s;0 s c];
end
function R = roty(a)
c=cosd(a); s=sind(a); R=[c 0 s;0 1 0;-s 0 c];
end
function R = rotz(a)
c=cosd(a); s=sind(a); R=[c -s 0;s c 0;0 0 1];
end
function R = eul2rotm(e,varargin)
c=cos(e); s=sin(e); R=[c(1) -s(1) 0;s(1) c(1) 0;0 0 1]*[c(2) 0 s(2);0 1 0;-s(2) 0 c(2)]*[1 0 0;0 c(3) -s(3);0 s(3) c(3)];
end
function e = rotm2eul(R,varargin)
e=[atan2(R(2,1),R(1,1)), asin(max(-1,min(1,-R(3,1)))), atan2(R(3,2),R(3,3))];
end
function R = angle2dcm(a,b,c,varargin)
R = eul2rotm([a b c])';
end
function [a,b,c] = dcm2angle(D,varargin)
e = rotm2eul(D'); a=e(1); b=e(2); c=e(3);
end
function R = quat2dcm(q)
R = quat2rotm(q)';
end
function R = quat2rotm(q)
q=q/norm(q); w=q(1); x=q(2); y=q(3); z=q(4); R=[1-2*(y^2+z^2) 2*(x*y-w*z) 2*(x*z+w*y);2*(x*y+w*z) 1-2*(x^2+z^2) 2*(y*z-w*x);2*(x*z-w*y) 2*(y*z+w*x) 1-2*(x^2+y^2)];
end
function q = rotm2quat(R)
[V,D]=eig([R(1,1)-R(2,2)-R(3,3) 0 0 0;R(1,2)+R(2,1) R(2,2)-R(1,1)-R(3,3) 0 0;R(1,3)+R(3,1) R(2,3)+R(3,2) R(3,3)-R(1,1)-R(2,2) 0;R(3,2)-R(2,3) R(1,3)-R(3,1) R(2,1)-R(1,2) trace(R)]+tril([R(1,1)-R(2,2)-R(3,3) 0 0 0;R(1,2)+R(2,1) R(2,2)-R(1,1)-R(3,3) 0 0;R(1,3)+R(3,1) R(2,3)+R(3,2) R(3,3)-R(1,1)-R(2,2) 0;R(3,2)-R(2,3) R(1,3)-R(3,1) R(2,1)-R(1,2) trace(R)],-1)'); [~,k]=max(diag(D)); v=V(:,k); q=[v(4) v(1:3)']; if q(1)<0, q=-q; end
end
function q = quatmultiply(a,b)
q=[a(1)*b(1)-a(2:4)*b(2:4)', a(1)*b(2:4)+b(1)*a(2:4)+cross(a(2:4),b(2:4))];
end
function q = angle2quat(a,b,c,varargin)
q = rotm2quat(eul2rotm([a b c]));
end
function [T,a,P,rho] = atmosisa(h)
h=max(0,min(20000,h)); T=288.15-0.0065*min(h,11000); P=101325*(T/288.15).^5.255876; k=h>11000; P(k)=P(k).*exp(-9.80665*(h(k)-11000)./(287.0531*T(k))); rho=P./(287.0531*T); a=sqrt(1.4*287.0531*T);
end
function p = lla2ecef(l)
a=6378137; f=1/298.257223563; e2=f*(2-f); s=sind(l(:,1)); c=cosd(l(:,1)); N=a./sqrt(1-e2*s.^2); p=[(N+l(:,3)).*c.*cosd(l(:,2)), (N+l(:,3)).*c.*sind(l(:,2)), (N*(1-e2)+l(:,3)).*s];
end
function l = ecef2lla(p)
a=6378137; f=1/298.257223563; e2=f*(2-f); r=hypot(p(:,1),p(:,2)); la=atan2(p(:,3),r*(1-e2)); for k=1:8, N=a./sqrt(1-e2*sin(la).^2); la=atan2(p(:,3)+e2*N.*sin(la),r); end, h=r./cos(la)-N; l=[la*180/pi atan2d(p(:,2),p(:,1)) h];
end
function o = odeset(varargin)
o=struct('RelTol',[],'AbsTol',[],'MaxStep',[],'InitialStep',[],'Events',[],'Refine',[],'OutputFcn',[],'Mass',[],'Jacobian',[],'NonNegative',[]); i=1;
if nargin && isstruct(varargin{1}), q=varargin{1}; for f=fieldnames(q)', o.(f{1})=q.(f{1}); end, i=2; end
fn=fieldnames(o); while i<nargin, k=find(strcmpi(fn,varargin{i})); if isempty(k), o.(varargin{i})=varargin{i+1}; else, o.(fn{k})=varargin{i+1}; end, i=i+2; end
end
function v = odeget(o,n,d)
v=[]; if isfield(o,n), v=o.(n); end, if isempty(v) && nargin>2, v=d; end
end
function varargout = ode45(f,ts,y0,varargin)
A={0,1/5,[3/40 9/40],[44/45 -56/15 32/9],[19372/6561 -25360/2187 64448/6561 -212/729],[9017/3168 -355/33 46732/5247 49/176 -5103/18656],[35/384 0 500/1113 125/192 -2187/6784 11/84]};
c=[0 1/5 3/10 4/5 8/9 1 1]; e=[71/57600 0 -71/16695 71/1920 -17253/339200 22/525 -1/40];
D=[1 -183/64 37/12 -145/128;0 0 0 0;0 1500/371 -1000/159 1000/371;0 -125/32 125/12 -375/64;0 9477/3392 -729/106 25515/6784;0 -11/7 11/3 -55/28;0 3/2 -4 5/2];
if nargout==0, [t,y]=rkode(f,ts,y0,A,c,e,5,D,4,varargin{:}); plot(t,y,'-o'); varargout={}; else, [varargout{1:nargout}]=rkode(f,ts,y0,A,c,e,5,D,4,varargin{:}); end
end
function varargout = ode113(varargin)
if nargout==0, [t,y]=ode45(varargin{:}); plot(t,y,'-o'); varargout={}; else, [varargout{1:nargout}]=ode45(varargin{:}); end
end
function varargout = ode78(varargin)
if nargout==0, [t,y]=ode45(varargin{:}); plot(t,y,'-o'); varargout={}; else, [varargout{1:nargout}]=ode45(varargin{:}); end
end
function varargout = ode89(varargin)
if nargout==0, [t,y]=ode45(varargin{:}); plot(t,y,'-o'); varargout={}; else, [varargout{1:nargout}]=ode45(varargin{:}); end
end
function varargout = ode23(f,ts,y0,varargin)
A={0,1/2,[0 3/4],[2/9 1/3 4/9]}; c=[0 1/2 3/4 1]; e=[-5/72 1/12 1/9 -1/8]; D=[1 -4/3 5/9;0 1 -2/3;0 4/3 -8/9;0 -1 1];
if nargout==0, [t,y]=rkode(f,ts,y0,A,c,e,3,D,1,varargin{:}); plot(t,y,'-o'); varargout={}; else, [varargout{1:nargout}]=rkode(f,ts,y0,A,c,e,3,D,1,varargin{:}); end
end
function varargout = rkode(f,ts,y0,A,c,e,q,D,refine,varargin)
o=struct(); ex={}; if ~isempty(varargin), if isstruct(varargin{1}), o=varargin{1}; end, ex=varargin(2:end); end
rt=odeget(o,'RelTol',1e-3); at=odeget(o,'AbsTol',1e-6); at=at(:); refine=odeget(o,'Refine',refine); ev=odeget(o,'Events'); y=y0(:); t=ts(1); tf=ts(end); d=sign(tf-t); hm=odeget(o,'MaxStep',abs(tf-t)/10); s=numel(A); fix=numel(ts)>2; nn=odeget(o,'NonNegative');
K=zeros(numel(y),s); K(:,1)=f(t,y,ex{:}); th=at./rt; h=odeget(o,'InitialStep'); if isempty(h), rh=norm(K(:,1)./max(abs(y),th),inf)/(0.8*rt^(1/q)); h=min(hm,abs(tf-t)); if h*rh>1, h=1/rh; end, end
T=zeros(1,256); Y=zeros(numel(y),256); T(1)=t; Y(:,1)=y; n=1; nx=2; te=[]; ye=[]; ie=[]; if ~isempty(ev), v0=ev(t,y,ex{:}); v0=v0(:); end, stop=false; nst=0; nf=0;
while (tf-t)*d>0 && ~stop
  hmin=16*eps(t); h=min(hm,max(hmin,h)); last=false; if 1.1*h>=abs(tf-t), h=abs(tf-t); last=true; end, bad=false;
  while true
    hd=h*d; for i=2:s, K(:,i)=f(t+c(i)*hd,y+K(:,1:i-1)*(hd*A{i}(1:i-1)'),ex{:}); end
    yn=y+K(:,1:s-1)*(hd*A{s}'); er=h*norm((K*e')./max(max(abs(y),abs(yn)),th),inf); if last, tn=tf; else, tn=t+hd; end
    if er>rt || isnan(er)
      nf=nf+1; if h<=hmin, warning('MATLAB:ode45:IntegrationTolNotMet','t=%g noktasında adım çok küçüldü; çözüm durduruldu.',t); stop=true; break, end
      if ~bad && ~isnan(er), h=max(hmin,h*max(0.1,0.8*(rt/er)^(1/q))); else, h=max(hmin,0.5*h); end, bad=true; last=false;
    else, break, end
  end
  if stop, break, end
  nst=nst+1; if ~isempty(nn), yn(nn)=max(yn(nn),0); end, tq=[]; 
  if ~isempty(ev)
    [v1,it,dr]=ev(tn,yn,ex{:}); v1=v1(:); hit=find(sign(v0)~=sign(v1) & v0~=0 & (dr(:)==0 | (dr(:)>0 & v1>v0) | (dr(:)<0 & v1<v0)))';
    if ~isempty(hit), E=zeros(1,numel(hit)); for m=1:numel(hit), a=0; b=1; for z=1:52, g=(a+b)/2; vg=ev(t+g*hd,odi(y,K,hd,g,D),ex{:}); if sign(vg(hit(m)))==sign(v0(hit(m))), a=g; else, b=g; end, end, E(m)=b; end
      [E,p]=sort(E); hit=hit(p); for m=1:numel(hit), te(end+1,1)=t+E(m)*hd; ye(end+1,:)=odi(y,K,hd,E(m),D)'; ie(end+1,1)=hit(m); if it(hit(m)), stop=true; tn=te(end); yn=ye(end,:)'; break, end, end, end
    v0=v1;
  end
  if fix, while nx<=numel(ts) && d*(ts(nx)-tn)<=0, tq(end+1)=ts(nx); nx=nx+1; end, if stop, tq(end+1)=tn; end
  else, if refine>1, tq=[t+(tn-t)*(1:refine-1)/refine tn]; else, tq=tn; end, end
  for m=1:numel(tq), n=n+1; if n>numel(T), T(2*n)=0; Y(1,2*n)=0; end, T(n)=tq(m); if tq(m)==tn, Y(:,n)=yn; else, Y(:,n)=odi(y,K,hd,(tq(m)-t)/hd,D); end, end
  if ~bad, g=1.25*(er/rt)^(1/q); if g>0.2, h=h/g; else, h=5*h; end, end
  t=tn; y=yn; K(:,1)=K(:,s); if ~isempty(nn), K(:,1)=f(t,y,ex{:}); end
  prog__((t-ts(1))/(tf-ts(1)),'diferansiyel denklem');
end
T=T(1:n)'; Y=Y(:,1:n).'; if nargout==1 , varargout={struct('x',T','y',Y.','xe',te','ye',ye.','ie',ie','stats',struct('nsteps',nst,'nfailed',nf))}; else, varargout={T,Y,te,ye,ie}; end
end
function y = odi(y0,K,h,s,D)
y = y0 + K*(D*(h*(s.^(1:size(D,2)))'));
end
function varargout = ode23s(f,ts,y0,varargin)
o=struct(); ex={}; if ~isempty(varargin), if isstruct(varargin{1}), o=varargin{1}; end, ex=varargin(2:end); end
rt=odeget(o,'RelTol',1e-3); at=odeget(o,'AbsTol',1e-6); at=at(:); y=y0(:); t=ts(1); tf=ts(end); dr=sign(tf-t); hm=odeget(o,'MaxStep',abs(tf-t)/10); n=numel(y); I=eye(n); Mm=odeget(o,'Mass',I); d=1/(2+sqrt(2)); e32=6+sqrt(2); f0=f(t,y,ex{:}); th=at/rt; rh=norm(f0./max(abs(y),th),inf)/(0.8*rt^(1/3)); h=min(hm,abs(tf-t)); if h*rh>1, h=1/rh; end
T=t; Y=y.'; fix=numel(ts)>2; nx=2;
while (tf-t)*dr>0
  h=min(hm,max(16*eps(t),h)); last=false; if 1.1*h>=abs(tf-t), h=abs(tf-t); last=true; end
  J=zeros(n); for k=1:n, dl=sqrt(eps)*max(abs(y(k)),1e-5); yy=y; yy(k)=yy(k)+dl; J(:,k)=(f(t,yy,ex{:})-f0)/dl; end, dt=dr*sqrt(eps)*max(abs(t),h); ft=(f(t+dt,y,ex{:})-f0)/dt;
  while true
    hd=h*dr; W=Mm-hd*d*J; k1=W\(f0+hd*d*ft); f1=f(t+hd/2,y+hd/2*k1,ex{:}); k2=W\(f1-Mm*k1)+k1; yn=y+hd*k2; tn=t+hd; if last, tn=tf; end, f2=f(tn,yn,ex{:}); k3=W\(f2-e32*(Mm*k2-f1)-2*(Mm*k1-f0)+hd*d*ft); er=h/6*norm((k1-2*k2+k3)./max(max(abs(y),abs(yn)),th),inf);
    if er<=rt, break, end, if h<=16*eps(t), error('MATLAB:ode23s','t=%g noktasında adım çok küçüldü.',t); end, h=max(16*eps(t),h*max(0.1,0.8*(rt/er)^(1/3))); last=false;
  end
  if fix, while nx<=numel(ts) && dr*(ts(nx)-tn)<=0, s=(ts(nx)-t)/hd; T(end+1,1)=ts(nx); if s==1, Y(end+1,:)=yn.'; else, Y(end+1,:)=(y+hd*(k1*s*(1-s)/(1-2*d)+k2*s*(s-2*d)/(1-2*d))).'; end, nx=nx+1; end, else, T(end+1,1)=tn; Y(end+1,:)=yn.'; end
  t=tn; y=yn; f0=f2; h=h*min(5,1/max(0.2,1.25*(er/rt)^(1/3)));
end
if nargout==1, varargout={struct('x',T','y',Y.')}; else, varargout={T,Y,[],[],[]}; end
end
function varargout = ode15s(varargin)
if nargout==0, [t,y]=ode23s(varargin{:}); plot(t,y,'-o'); varargout={}; else, [varargout{1:nargout}]=ode23s(varargin{:}); end
end
function varargout = ode23t(varargin)
if nargout==0, [t,y]=ode23s(varargin{:}); plot(t,y,'-o'); varargout={}; else, [varargout{1:nargout}]=ode23s(varargin{:}); end
end
function varargout = ode23tb(varargin)
if nargout==0, [t,y]=ode23s(varargin{:}); plot(t,y,'-o'); varargout={}; else, [varargout{1:nargout}]=ode23s(varargin{:}); end
end
function y = deval(sol,x)
if ~isstruct(sol), t=sol; sol=x; x=t; end
y = interp1(sol.x.',sol.y.',x(:),'spline').'; if size(sol.y,1)==1, y=y(:).'; end
end
function [x,fv,flag,out,g,H] = fminunc(f,x0,varargin)
[x,fv,g,H,k]=bfgs(f,x0,1e-8,400); flag=1; out=struct('iterations',k);
end
function [x,fv,g,H,k] = bfgs(f,x0,tol,mx)
x=x0(:); n=numel(x); sz=size(x0); F=@(v)f(reshape(v,sz)); H=eye(n); fv=F(x); g=ngr(F,x);
for k=1:mx
  if norm(g,inf)<=tol*(1+abs(fv)), break, end
  p=-H*g; if g'*p>=0, H=eye(n); p=-g; end, a=1; if k==1, a=min(1,1/norm(g,1)); end, ok=false;
  for j=1:50, xn=x+a*p; fn=F(xn); if fn<=fv+1e-4*a*(g'*p), ok=true; break, end, a=a/2; end
  if ~ok, if isequal(H,eye(n)), break, end, H=eye(n); continue, end
  gn=ngr(F,xn); s=xn-x; yy=gn-g; sy=s'*yy; if sy>1e-12*norm(s)*norm(yy), if k==1, H=H*sy/(yy'*yy); end, r=1/sy; V=eye(n)-r*s*yy'; H=V*H*V'+r*(s*s'); end
  df=abs(fv-fn); x=xn; fv=fn; g=gn; if norm(s)<=1e-12*(1+norm(x)) && df<=1e-14*(1+abs(fv)), break, end
end
x=reshape(x,sz); if nargout>3, H=inv(H); end
end
function g = ngr(F,x)
g=zeros(numel(x),1); for i=1:numel(x), h=eps^(1/3)*max(1,abs(x(i))); e=zeros(numel(x),1); e(i)=h; g(i)=(F(x+e)-F(x-e))/(2*h); end
end
function [x,fv,flag,out,lam] = fmincon(f,x0,A,b,Aeq,beq,lb,ub,nl,varargin)
if nargin<3, A=[]; b=[]; end, if nargin<5, Aeq=[]; beq=[]; end, if nargin<7, lb=[]; end, if nargin<8, ub=[]; end, if nargin<9, nl=[]; end
x=x0; if ~isempty(lb), x=max(x,reshape(lb,size(x))); end, if ~isempty(ub), x=min(x,reshape(ub,size(x))); end
G=@(v)fmcI(v,A,b,lb,ub,nl); E=@(v)fmcE(v,Aeq,beq,nl); u=zeros(numel(G(x)),1); w=zeros(numel(E(x)),1); mu=10; pv=Inf; flag=0;
for k=1:40
  L=@(v)f(v)+fmcP(G(v),E(v),u,w,mu); xn=bfgs(L,x,1e-7,200); g=G(xn); e=E(xn); u=max(0,u+mu*g); w=w+mu*e; vi=max([0;max(0,g);abs(e)]); d=norm(xn(:)-x(:)); x=xn;
  if vi<1e-8 && d<=1e-8*(1+norm(x(:))), flag=1; break, end, if vi>0.25*pv, mu=min(1e8,mu*5); end, pv=vi;
end
if vi<1e-6, flag=1; else, flag=-2; end, if ~isempty(lb), x=max(x,reshape(lb,size(x))); end, if ~isempty(ub), x=min(x,reshape(ub,size(x))); end
fv=f(x); out=struct('iterations',k,'constrviolation',vi); lam=struct('ineq',u,'eq',w);
end
function p = fmcP(g,e,u,w,mu)
p=0; if ~isempty(g), p=sum(max(0,u+mu*g).^2-u.^2)/(2*mu); end, if ~isempty(e), p=p+sum(w.*e)+mu/2*sum(e.^2); end
end
function g = fmcI(v,A,b,lb,ub,nl)
v=v(:); g=zeros(0,1); if ~isempty(A), g=[g;A*v-b(:)]; end, if ~isempty(lb), k=isfinite(lb(:)); l=lb(:); g=[g;l(k)-v(k)]; end, if ~isempty(ub), k=isfinite(ub(:)); l=ub(:); g=[g;v(k)-l(k)]; end, if ~isempty(nl), [c,q]=nl(v); g=[g;c(:)]; end
end
function e = fmcE(v,A,b,nl)
e=zeros(0,1); if ~isempty(A), e=A*v(:)-b(:); end, if ~isempty(nl), [c,q]=nl(v); e=[e;q(:)]; end
end
function [x,fv,flag] = quadprog(H,f,A,b,Aeq,beq,lb,ub,x0,varargin)
n=size(H,1); if nargin<2||isempty(f), f=zeros(n,1); end, if nargin<3, A=[]; b=[]; end, if nargin<5, Aeq=[]; beq=[]; end, if nargin<7, lb=[]; end, if nargin<8, ub=[]; end, if nargin<9||isempty(x0), x0=zeros(n,1); end
[x,fv,flag]=fmincon(@(v)0.5*v(:)'*H*v(:)+f(:)'*v(:),x0(:),A,b,Aeq,beq,lb,ub);
end
function [x,fv,flag] = linprog(f,A,b,Aeq,beq,lb,ub,varargin)
f=f(:); n=numel(f); if nargin<2, A=[]; b=[]; end, if nargin<4, Aeq=[]; beq=[]; end, if nargin<6||isempty(lb), lb=-inf(n,1); end, if nargin<7||isempty(ub), ub=inf(n,1); end, lb=lb(:); ub=ub(:);
S=zeros(n,0); x0=zeros(n,1); c=zeros(0,1); Ai=A; bi=b(:); if isempty(Ai), Ai=zeros(0,n); bi=zeros(0,1); end
for i=1:n, e=zeros(n,1); e(i)=1; if isfinite(lb(i)), x0(i)=lb(i); S(:,end+1)=e; if isfinite(ub(i)), Ai(end+1,:)=e'; bi(end+1,1)=ub(i); end
elseif isfinite(ub(i)), x0(i)=ub(i); S(:,end+1)=-e; else, S(:,end+1)=e; S(:,end+1)=-e; end, end
m=size(Ai,1); if isempty(Aeq), Aeq=zeros(0,n); beq=zeros(0,1); end
M=[Ai*S eye(m);Aeq*S zeros(size(Aeq,1),m)]; r=[bi-Ai*x0;beq(:)-Aeq*x0]; c=[S'*f;zeros(m,1)]; k=r<0; M(k,:)=-M(k,:); r(k)=-r(k); [p,q]=size(M);
T=[M eye(p) r]; bs=q+(1:p); [T,bs,ok]=smpx(T,bs,[zeros(q,1);ones(p,1)]); x=[]; fv=[]; 
z=zeros(q+p,1); z(bs)=T(:,end); if sum(z(q+1:end))>1e-8*(1+norm(r)), flag=-2; return, end
for i=1:p, if bs(i)>q, j=find(abs(T(i,1:q))>1e-9,1); if ~isempty(j), [T,bs]=spiv(T,bs,i,j); end, end, end
kp=bs<=q; T=T(kp,[1:q end]); bs=bs(kp); [T,bs,ok]=smpx(T,bs,c); if ~ok, flag=-3; return, end, z=zeros(q,1); z(bs)=T(:,end); x=x0+S*z(1:size(S,2)); fv=f'*x; flag=1;
end
function [T,bs,ok] = smpx(T,bs,c)
ok=true; n=numel(c); for it=1:5000, rc=c'-c(bs)'*T(:,1:n); if it<1000, [v,j]=min(rc); if v>-1e-9, return, end, else, j=find(rc<-1e-9,1); if isempty(j), return, end, end, a=T(:,j); q=T(:,end)./a; q(a<=1e-10)=inf; [v,i]=min(q); if isinf(v), ok=false; return, end, [T,bs]=spiv(T,bs,i,j); end
end
function [T,bs] = spiv(T,bs,i,j)
T(i,:)=T(i,:)/T(i,j); for k=[1:i-1 i+1:size(T,1)], T(k,:)=T(k,:)-T(k,j)*T(i,:); end, bs(i)=j;
end
`;
  LIB.stat = String.raw`
function y = geomean(x,varargin)
y = exp(mean(log(x),varargin{:}));
end
function y = harmmean(x,varargin)
y = 1./mean(1./x,varargin{:});
end
function y = iqr(x,varargin)
if isvector(x), y = prctile(x,75)-prctile(x,25); else, y = prctile(x,75,varargin{:})-prctile(x,25,varargin{:}); end
end
function y = mad(x,f)
if nargin<2, f=0; end
if isvector(x), x=x(:); end
if f, y = median(abs(x-median(x))); else, y = mean(abs(x-mean(x))); end
end
function y = trimmean(x,p,varargin)
if isvector(x), x=x(:); end
x=sort(x); n=size(x,1); k=round(n*p/200); y=mean(x(k+1:n-k,:),1);
end
function y = nanmean(x,varargin)
y = mean(x,varargin{:},'omitnan');
end
function y = nansum(x,varargin)
y = sum(x,varargin{:},'omitnan');
end
function y = nanstd(x,varargin)
y = std(x,varargin{:},'omitnan');
end
function y = nanmedian(x,varargin)
y = median(x,varargin{:},'omitnan');
end
function varargout = nanmax(varargin)
[varargout{1:max(1,nargout)}] = max(varargin{:});
end
function varargout = nanmin(varargin)
[varargout{1:max(1,nargout)}] = min(varargin{:});
end
function y = normpdf(x,m,s)
if nargin<2, m=0; end, if nargin<3, s=1; end
y = exp(-((x-m)./s).^2/2)./(s*sqrt(2*pi));
end
function y = normcdf(x,m,s,u)
if nargin<2, m=0; end, if nargin<3, s=1; end
z=(x-m)./s; if nargin>3, z=-z; end, y = erfc(-z/sqrt(2))/2;
end
function x = norminv(p,m,s)
if nargin<2, m=0; end, if nargin<3, s=1; end
x = m - s.*sqrt(2).*erfcinv(2*p);
end
function r = normrnd(m,s,varargin)
if isempty(varargin), varargin={size(m+s)}; end, r = m+s.*randn(varargin{:});
end
function r = mvnrnd(m,S,n)
if nargin<3, n=1; end, r = m(:)'+randn(n,numel(m))*chol(S);
end
function y = unifpdf(x,a,b)
if nargin<2, a=0; b=1; end, y=(x>=a&x<=b)./(b-a);
end
function y = unifcdf(x,a,b)
if nargin<2, a=0; b=1; end, y=min(1,max(0,(x-a)./(b-a)));
end
function r = unifrnd(a,b,varargin)
if isempty(varargin), varargin={size(a+b)}; end, r=a+(b-a).*rand(varargin{:});
end
function y = exppdf(x,m)
if nargin<2, m=1; end, y=(x>=0).*exp(-x./m)./m;
end
function y = expcdf(x,m)
if nargin<2, m=1; end, y=(x>=0).*(1-exp(-x./m));
end
function x = expinv(p,m)
if nargin<2, m=1; end, x=-m.*log(1-p);
end
function r = exprnd(m,varargin)
if isempty(varargin), varargin={size(m)}; end, r=-m.*log(rand(varargin{:}));
end
function y = poisspdf(k,l)
y=(k>=0&k==floor(k)).*exp(-l+k.*log(l)-gammaln(k+1));
end
function y = poisscdf(k,l)
k=floor(k); y=zeros(size(k)); q=k>=0; y(q)=1-gammainc(l,k(q)+1);
end
function r = poissrnd(l,varargin)
if isempty(varargin), varargin={size(l)}; end, r=zeros(varargin{:}); if isscalar(l), l=l*ones(size(r)); end
for i=1:numel(r), if l(i)<500, L=exp(-l(i)); p=rand; while p>L, r(i)=r(i)+1; p=p*rand; end, else, r(i)=max(0,round(l(i)+sqrt(l(i))*randn)); end, end
end
function y = binopdf(k,n,p)
y=(k>=0&k<=n&k==floor(k)).*exp(gammaln(n+1)-gammaln(k+1)-gammaln(n-k+1)+k.*log(p)+(n-k).*log(1-p));
end
function y = binocdf(k,n,p)
k=floor(k); y=zeros(size(k)); for i=1:numel(k), if k(i)>=n, y(i)=1; elseif k(i)>=0, y(i)=1-betainc(p,k(i)+1,n-k(i)); end, end
end
function r = binornd(n,p,varargin)
if isempty(varargin), varargin={1,1}; end, r=zeros(varargin{:}); for i=1:numel(r), r(i)=sum(rand(1,n)<p); end
end
function y = gampdf(x,a,b)
if nargin<3, b=1; end, y=(x>=0).*exp((a-1).*log(max(x,realmin))-x./b-gammaln(a)-a.*log(b));
end
function y = gamcdf(x,a,b)
if nargin<3, b=1; end, y=gammainc(max(0,x)./b,a);
end
function x = gaminv(p,a,b)
if nargin<3, b=1; end, x=b.*invc(@(v)gammainc(v,a),p,0,max(10,10*a));
end
function y = chi2pdf(x,v)
y=gampdf(x,v/2,2);
end
function y = chi2cdf(x,v,u)
y=gammainc(max(0,x)/2,v/2); if nargin>2, y=1-y; end
end
function x = chi2inv(p,v)
x=2*gaminv(p,v/2);
end
function y = tpdf(x,v)
y=exp(gammaln((v+1)/2)-gammaln(v/2))./sqrt(v*pi).*(1+x.^2./v).^(-(v+1)/2);
end
function y = tcdf(x,v,u)
if nargin>2, x=-x; end, y=betainc(v./(v+x.^2),v/2,0.5)/2; k=x>0; y(k)=1-y(k);
end
function x = tinv(p,v)
x=zeros(size(p)); for i=1:numel(p), q=p(i); if q==0.5, continue, end, s=1; if q<0.5, q=1-q; s=-1; end, x(i)=s*invc(@(z)tcdf(z,v),q,0,10); end
end
function y = fcdf(x,a,b)
y=betainc(a*max(0,x)./(a*max(0,x)+b),a/2,b/2);
end
function x = finv(p,a,b)
x=invc(@(z)fcdf(z,a,b),p,0,10);
end
function y = betapdf(x,a,b)
y=(x>=0&x<=1).*x.^(a-1).*(1-x).^(b-1)./beta(a,b);
end
function y = betacdf(x,a,b)
y=betainc(min(1,max(0,x)),a,b);
end
function y = wblpdf(x,a,b)
if nargin<3, b=1; end, y=(x>=0).*b./a.*(max(x,0)./a).^(b-1).*exp(-(max(x,0)./a).^b);
end
function y = wblcdf(x,a,b)
if nargin<3, b=1; end, y=1-exp(-(max(x,0)./a).^b);
end
function x = wblinv(p,a,b)
if nargin<3, b=1; end, x=a.*(-log(1-p)).^(1./b);
end
function r = wblrnd(a,b,varargin)
if isempty(varargin), varargin={1,1}; end, r=a*(-log(rand(varargin{:}))).^(1/b);
end
function y = raylpdf(x,s)
y=(x>=0).*x./s.^2.*exp(-x.^2./(2*s.^2));
end
function y = raylcdf(x,s)
y=(x>=0).*(1-exp(-x.^2./(2*s.^2)));
end
function x = raylinv(p,s)
x=s.*sqrt(-2*log(1-p));
end
function y = lognpdf(x,m,s)
if nargin<2, m=0; end, if nargin<3, s=1; end, y=(x>0).*exp(-(log(max(x,realmin))-m).^2./(2*s.^2))./(max(x,realmin).*s*sqrt(2*pi));
end
function y = logncdf(x,m,s)
if nargin<2, m=0; end, if nargin<3, s=1; end, y=normcdf(log(max(x,0)),m,s);
end
function x = invc(F,p,lo,hi)
x=zeros(size(p)); for i=1:numel(p), if p(i)<=0, x(i)=lo; continue, end, if p(i)>=1, x(i)=Inf; continue, end, a=lo; b=hi; while F(b)<p(i), a=b; b=2*b; end, for k=1:200, c=(a+b)/2; if c==a||c==b, break, end, if F(c)<p(i), a=c; else, b=c; end, end, x(i)=(a+b)/2; end
end
function x = gammaincinv(p,a,varargin)
if nargin>2 && strcmp(varargin{1},'upper'), p=1-p; end, x=gaminv(p,a);
end
function y = pdf(n,x,varargin)
y=feval([dnm(n) 'pdf'],x,varargin{:});
end
function y = cdf(n,x,varargin)
y=feval([dnm(n) 'cdf'],x,varargin{:});
end
function y = icdf(n,x,varargin)
y=feval([dnm(n) 'inv'],x,varargin{:});
end
function r = random(n,varargin)
r=feval([dnm(n) 'rnd'],varargin{:});
end
function s = dnm(n)
m=containers.Map({'normal','uniform','exponential','poisson','binomial','gamma','chisquare','weibull','rayleigh','lognormal','beta','t','f'},{'norm','unif','exp','poiss','bino','gam','chi2','wbl','rayl','logn','beta','t','f'}); n=lower(n); if isKey(m,n), s=m(n); else, s=n; end
end
function [m,s,mci,sci] = normfit(x,a)
if nargin<2, a=0.05; end, x=x(:); n=numel(x); m=mean(x); s=std(x); d=tinv(1-a/2,n-1)*s/sqrt(n); mci=[m-d;m+d]; sci=[s*sqrt((n-1)/chi2inv(1-a/2,n-1));s*sqrt((n-1)/chi2inv(a/2,n-1))];
end
function [h,p,ci,st] = ttest(x,y,varargin)
a=0.05; if nargin<2||isempty(y), y=0; end, k=find(cellfun(@(q)ischar(q)&&strcmpi(q,'alpha'),varargin)); if ~isempty(k), a=varargin{k+1}; end
d=x(:)-y(:); d=d(~isnan(d)); n=numel(d); se=std(d)/sqrt(n); t=mean(d)/se; p=2*tcdf(-abs(t),n-1); h=double(p<=a); if isscalar(y), m0=y; else, m0=0; end, c=tinv(1-a/2,n-1)*se; ci=mean(d)+m0+[-c c]; st=struct('tstat',t,'df',n-1,'sd',std(d));
end
function [h,p,ci,st] = ttest2(x,y,varargin)
x=x(:); y=y(:); n=numel(x); m=numel(y); df=n+m-2; s=sqrt(((n-1)*var(x)+(m-1)*var(y))/df); se=s*sqrt(1/n+1/m); t=(mean(x)-mean(y))/se; p=2*tcdf(-abs(t),df); h=double(p<=0.05); c=tinv(0.975,df)*se; ci=mean(x)-mean(y)+[-c c]; st=struct('tstat',t,'df',df,'sd',s);
end
function [p,tbl,st] = anova1(x,g,varargin)
if nargin<2||isempty(g), g=repmat(1:size(x,2),size(x,1),1); end, x=x(:); [u,~,k]=unique(g(:)); N=numel(x); G=numel(u); m=mean(x); sb=0; sw=0; for i=1:G, v=x(k==i); sb=sb+numel(v)*(mean(v)-m)^2; sw=sw+sum((v-mean(v)).^2); end
F=(sb/(G-1))/(sw/(N-G)); p=1-fcdf(F,G-1,N-G); tbl={'Source','SS','df','MS','F','Prob>F';'Groups',sb,G-1,sb/(G-1),F,p;'Error',sw,N-G,sw/(N-G),[],[];'Total',sb+sw,N-1,[],[],[]}; st=struct('df',N-G,'s',sqrt(sw/(N-G)));
end
function [h,p,k] = kstest(x,varargin)
x=sort(x(:)); n=numel(x); F=normcdf(x); k=max(max((1:n)'/n-F),max(F-(0:n-1)'/n)); l=(sqrt(n)+0.12+0.11/sqrt(n))*k; j=1:100; p=min(1,max(0,2*sum((-1).^(j-1).*exp(-2*l^2*j.^2)))); h=p<=0.05;
end
function [b,bint,r,rint,st] = regress(y,X,varargin)
b=X\y; r=y-X*b; [n,k]=size(X); df=n-k; s2=sum(r.^2)/df; se=sqrt(diag(inv(X'*X))*s2); t=tinv(0.975,df); bint=[b-t*se b+t*se]; rint=[r-t*sqrt(s2) r+t*sqrt(s2)]; R2=1-sum(r.^2)/sum((y-mean(y)).^2); F=(R2/(k-1))/((1-R2)/df); st=[R2 F 1-fcdf(F,k-1,df) s2];
end
function [b,r,J,C,mse] = nlinfit(X,y,f,b0,varargin)
b=lsqcurvefit(f,b0,X,y); r=y-f(b,X); n=numel(y); k=numel(b); J=zeros(n,k); for i=1:k, h=1e-6*max(1,abs(b(i))); q=b; q(i)=q(i)+h; d=(f(q,X)-f(b,X))/h; J(:,i)=d(:); end, mse=sum(r(:).^2)/(n-k); C=inv(J'*J)*mse;
end
function [c,s,l,t2,ex,mu] = pca(X,varargin)
mu=mean(X); X=X-mu; [U,S,V]=svd(X,'econ'); d=diag(S); n=size(X,1); k=min(n-1,size(X,2)); c=V(:,1:k); [~,i]=max(abs(c)); sg=sign(c(sub2ind(size(c),i,1:k))); c=c.*sg; s=X*c; l=d(1:k).^2/(n-1); ex=100*l/sum(l); t2=sum((s./sqrt(l')).^2,2);
end
function [ix,C,sd] = kmeans(X,k,varargin)
rp=1; q=find(cellfun(@(v)ischar(v)&&strcmpi(v,'replicates'),varargin)); if ~isempty(q), rp=varargin{q+1}; end, best=Inf; n=size(X,1);
for r=1:rp, c=X(randi(n),:); for j=2:k, d=min(pdist2(X,c),[],2).^2; w=cumsum(d)/sum(d); c(j,:)=X(find(w>=rand,1),:); end, o=zeros(n,1); for it=1:100, [d,i]=min(pdist2(X,c),[],2); if isequal(i,o), break, end, o=i; for j=1:k, if any(i==j), c(j,:)=mean(X(i==j,:),1); end, end, end
t=sum(d.^2); if t<best, best=t; ix=i; C=c; sd=accumarray(i,d.^2,[k 1]); end, end
end
function D = pdist2(X,Y,m,varargin)
if nargin<3, m='euclidean'; end, n=size(X,1); D=zeros(n,size(Y,1)); for j=1:size(Y,1), d=X-Y(j,:); switch lower(m), case 'euclidean', D(:,j)=sqrt(sum(d.^2,2)); case 'squaredeuclidean', D(:,j)=sum(d.^2,2); case 'cityblock', D(:,j)=sum(abs(d),2); case 'chebychev', D(:,j)=max(abs(d),[],2); case 'cosine', D(:,j)=1-X*Y(j,:)'./(sqrt(sum(X.^2,2))*norm(Y(j,:))); otherwise, error('pdist2: bilinmeyen ölçü %s',m); end, end
end
function d = pdist(X,varargin)
D=pdist2(X,X,varargin{:}); n=size(X,1); d=zeros(1,n*(n-1)/2); k=0; for i=1:n-1, d(k+(1:n-i))=D(i,i+1:n); k=k+n-i; end
end
function D = squareform(d)
if isvector(d)&&~isscalar(d), n=(1+sqrt(1+8*numel(d)))/2; D=zeros(n); k=0; for i=1:n-1, D(i,i+1:n)=d(k+(1:n-i)); D(i+1:n,i)=d(k+(1:n-i)).'; k=k+n-i; end, else, n=size(d,1); D=zeros(1,n*(n-1)/2); k=0; for i=1:n-1, D(k+(1:n-i))=d(i,i+1:n); k=k+n-i; end, end
end
function [ix,d] = knnsearch(X,Y,varargin)
k=1; q=find(cellfun(@(v)ischar(v)&&strcmpi(v,'k'),varargin)); if ~isempty(q), k=varargin{q+1}; end, [D,I]=sort(pdist2(X,Y),1); ix=I(1:k,:)'; d=D(1:k,:)';
end
function [f,xi,bw] = ksdensity(x,xi,varargin)
x=x(:); n=numel(x); s=median(abs(x-median(x)))/0.6745; if s==0, s=std(x); end, bw=s*(4/(3*n))^(1/5); if nargin<2||isempty(xi), xi=linspace(min(x)-3*bw,max(x)+3*bw,100); end, f=zeros(size(xi)); for i=1:numel(xi), f(i)=mean(normpdf((xi(i)-x)/bw))/bw; end
if nargout==0, plot(xi,f); end
end
function [f,x] = ecdf(y)
y=y(~isnan(y)); [u,~,k]=unique(y(:)); c=accumarray(k,1); f=[0;cumsum(c)/numel(y)]; x=[u(1);u]; if nargout==0, stairs(x,f); xlabel('x'); ylabel('F(x)'); end
end
function y = datasample(x,k,varargin)
if isvector(x), n=numel(x); y=x(randi(n,1,k)); else, y=x(randi(size(x,1),1,k),:); end
end
function y = randsample(x,k,varargin)
if isscalar(x), x=1:x; end, rp=~isempty(varargin)&&varargin{1}; if rp, y=x(randi(numel(x),1,k)); else, y=x(randperm(numel(x),k)); end, y=reshape(y,1,[]);
end
function b = bootstrp(n,f,varargin)
m=size(varargin{1},1); if m==1, m=numel(varargin{1}); end, for i=1:n, a=varargin; r=randi(m,1,m); for j=1:numel(a), if isvector(a{j}), a{j}=a{j}(r); else, a{j}=a{j}(r,:); end, end, q=f(a{:}); b(i,:)=q(:)'; end
end
function T = tabulate(x)
if iscell(x)||isstring(x), [u,~,k]=unique(cellstr(x)); c=accumarray(k(:),1); T=[u(:) num2cell(c) num2cell(100*c/sum(c))]; else, [u,~,k]=unique(x(:)); c=accumarray(k,1); T=[u c 100*c/sum(c)]; end
end
function T = crosstab(a,b)
[~,~,i]=unique(a(:)); [~,~,j]=unique(b(:)); T=accumarray([i j],1);
end
function b = ridge(y,X,k,varargin)
m=mean(X); s=std(X); Z=(X-m)./s; b=(Z'*Z+k*eye(size(X,2)))\(Z'*(y-mean(y)));
end
function histfit(x,n)
x=x(:); if nargin<2, n=ceil(sqrt(numel(x))); end, h=histogram(x,n); hold on; t=linspace(min(x),max(x),200); plot(t,normpdf(t,mean(x),std(x))*numel(x)*h.BinWidth,'r','LineWidth',2); hold off
end
function varargout = histcounts2(x,y,varargin)
nb=[10 10]; xe=[]; if nargin>2&&~ischar(varargin{1}), nb=varargin{1}; if nargin>3&&numel(varargin{2})>1, xe=nb; ye=varargin{2}; elseif isscalar(nb), nb=[nb nb]; end, end
if isempty(xe), xe=linspace(min(x(:)),max(x(:)),nb(1)+1); ye=linspace(min(y(:)),max(y(:)),nb(2)+1); end
i=discretize(x(:),xe); j=discretize(y(:),ye); k=~isnan(i)&~isnan(j); N=accumarray([i(k) j(k)],1,[numel(xe)-1 numel(ye)-1]); varargout={N,xe,ye};
end
function histogram2(x,y,varargin)
[N,a,b]=histcounts2(x,y,varargin{:}); imagesc((a(1:end-1)+a(2:end))/2,(b(1:end-1)+b(2:end))/2,N.'); axis xy; colorbar
end
`;
  LIB.sig = String.raw`
function y = fft2(x,m,n)
if nargin>1, x(m+1:end,:)=[]; x(:,n+1:end)=[]; if size(x,1)<m, x(m,1)=0; end, if size(x,2)<n, x(1,n)=0; end, end
y = fft(fft(x,[],1),[],2);
end
function y = ifft2(x)
y = ifft(ifft(x,[],1),[],2);
end
function C = conv2(a,b,c,d)
if nargin>2 && ~ischar(c), A=c; sh='full'; if nargin>3, sh=d; end, a=a(:); b=b(:).'; C=conv2(conv2(A,a,sh),b,sh); return, end
if nargin<3, c='full'; end
[m,n]=size(a); [p,q]=size(b); C=zeros(m+p-1,n+q-1); for i=1:p, for j=1:q, if b(i,j)~=0, C(i:i+m-1,j:j+n-1)=C(i:i+m-1,j:j+n-1)+b(i,j)*a; end, end, end
if strcmp(c,'same'), r=ceil((p-1)/2); s=ceil((q-1)/2); C=C(r+(1:m),s+(1:n)); elseif strcmp(c,'valid'), C=C(p:m,q:n); end
end
function C = filter2(b,x,s)
if nargin<3, s='same'; end, C=conv2(x,rot90(b,2),s);
end
function varargout = freqz(b,a,n,varargin)
if nargin<2, a=1; end, if nargin<3||isempty(n), n=512; end, fs=2*pi; wh=false; for i=1:numel(varargin), if ischar(varargin{i}), wh=strcmp(varargin{i},'whole'); else, fs=varargin{i}; end, end
if isscalar(n), if wh, w=(0:n-1)'/n*2*pi; else, w=(0:n-1)'/n*pi; end, else, w=n(:)*2*pi/fs; end
z=exp(-1i*w); h=polyval(fliplr(b(:).'),z)./polyval(fliplr(a(:).'),z); f=w*fs/(2*pi); 
if nargout==0, x=f; if fs==2*pi, x=w/pi; end, subplot(2,1,1); plot(x,20*log10(abs(h))); grid on; ylabel('Genlik (dB)'); subplot(2,1,2); plot(x,unwrap(angle(h))*180/pi); grid on; ylabel('Faz (derece)'); if fs==2*pi, xlabel('Normalize frekans (\times\pi rad/örnek)'); else, xlabel('Frekans (Hz)'); end, else, varargout={h,f}; end
end
function varargout = phasez(b,a,n,varargin)
if nargin<2, a=1; end, if nargin<3, n=512; end, [h,w]=freqz(b,a,n,varargin{:}); varargout={unwrap(angle(h)),w}; if nargout==0, plot(w,varargout{1}); grid on; varargout={}; end
end
function varargout = zplane(z,p)
if isrow(z), z=roots(z); if nargin>1, p=roots(p); else, p=zeros(numel(z),1); end, end
t=linspace(0,2*pi,200); plot(cos(t),sin(t),'k:'); hold on; plot(real(z),imag(z),'bo'); plot(real(p),imag(p),'rx','MarkerSize',8); axis equal; grid on; hold off; xlabel('Gerçel'); ylabel('Sanal'); varargout={};
end
function b = fir1(n,w,varargin)
ty=''; win=[]; sc=true; for i=1:numel(varargin), v=varargin{i}; if ischar(v), if strcmp(v,'noscale'), sc=false; elseif ~strcmp(v,'scale'), ty=lower(v); end, else, win=v(:).'; end, end
if isempty(ty), if isscalar(w), ty='low'; else, ty='bandpass'; end, end
if any(strcmp(ty,{'high','stop'})) && mod(n,2), n=n+1; end, if isempty(win)||numel(win)~=n+1, win=hamming(n+1).'; end
switch ty, case 'low', e=[0 w]; case 'high', e=[w 1]; case {'bandpass','dc-0'}, e=reshape(w,2,[])'; case {'stop','dc-1'}, e=reshape([0 w 1],2,[])'; end
m=(0:n)-n/2; b=zeros(1,n+1); for i=1:size(e,1), b=b+e(i,2)*sinc(e(i,2)*m)-e(i,1)*sinc(e(i,1)*m); end, b=b.*win;
if sc, if e(1,1)==0, f=0; elseif e(1,2)==1, f=1; else, f=mean(e(1,:)); end, b=b/abs(sum(b.*exp(-1i*pi*m*f))); end
end
function b = fir2(n,f,m,varargin)
g=interp1(f,m,linspace(0,1,513)); H=[g fliplr(g(2:end-1))].*exp(-1i*pi*[0:512 -511:-1]*n/1024*2/1); b=real(ifft(H)); b=b(1:n+1).*hamming(n+1).';
end
function b = firls(n,f,a,w)
if nargin<4, w=ones(1,numel(f)/2); end
if mod(n,2), error('firls: yalnız çift derece desteklenir.'); end
M=n/2; k=0:M; f=f(:)/2; q=zeros(1,2*M+1); c=zeros(M+1,1); for i=1:numel(w), f1=f(2*i-1); f2=f(2*i); m=(a(2*i)-a(2*i-1))/(f2-f1); d=a(2*i-1)-m*f1; g=0:2*M; q=q+w(i)*(f2*sinc(2*f2*g)-f1*sinc(2*f1*g)); 
r=(d+m*f2)*f2*sinc(2*f2*k)-(d+m*f1)*f1*sinc(2*f1*k); kk=k(2:end); r(2:end)=r(2:end)+m*(cos(2*pi*f2*kk)-cos(2*pi*f1*kk))./(4*pi^2*kk.^2); r(1)=r(1)-m*(f2^2-f1^2)/2; c=c+2*w(i)*r.'; end
Q=toeplitz(q(1:M+1))+hankel(q(1:M+1),q(M+1:2*M+1)); x=Q\c; b=[x(end:-1:2)'/2 x(1) x(2:end)'/2];
end
function varargout = cheby1(n,r,w,varargin)
e=sqrt(10^(r/10)-1); mu=asinh(1/e)/n; t=pi*(2*(1:n)-1)/(2*n); p=-sinh(mu)*sin(t)+1i*cosh(mu)*cos(t); k=real(prod(-p)); if ~mod(n,2), k=k/sqrt(1+e^2); end
[varargout{1:max(1,nargout)}]=iird([],p,k,w,varargin{:});
end
function varargout = cheby2(n,r,w,varargin)
d=1/sqrt(10^(r/10)-1); mu=asinh(1/d)/n; m=-n+1:2:n-1; m0=m(m~=0); z=1i./sin(m0*pi/(2*n)); p=-exp(1i*pi*m/(2*n)); p=sinh(mu)*real(p)+1i*cosh(mu)*imag(p); p=1./p; k=real(prod(-p)/prod(-z));
[varargout{1:max(1,nargout)}]=iird(z,p,k,w,varargin{:});
end
function varargout = ellip(n,rp,rs,w,varargin)
[z,p,k]=ellipap(n,rp,rs); [varargout{1:max(1,nargout)}]=iird(z,p,k,w,varargin{:});
end
function [z,p,k] = ellipap(n,rp,rs)
if n==1, z=[]; p=-sqrt(1/(10^(rp/10)-1)); k=-p; return, end
e2=10^(rp/10)-1; m1=e2/(10^(rs/10)-1); K1=ellipke(m1); K1p=ellipke(1-m1); q1=exp(-pi*K1p/K1); q=q1^(1/n); j=0:7; m=16*q*(sum(q.^(j.*(j+1)))/(1+2*sum(q.^((1:8).^2))))^4; K=ellipke(m); j=(1-mod(n,2)):2:n-1; [s,c,d]=ellipj(j*K/n,m*ones(size(j))); sn=s(abs(s)>1e-14); z=1i./(sqrt(m)*sn); z=[z conj(z)];
r=asc1(1/sqrt(e2),m1); v0=K*r/(n*K1); [sv,cv,dv]=ellipj(v0,1-m); p=-(c.*d*sv*cv+1i*s*dv)./(1-(d*sv).^2); if mod(n,2), a=p(abs(imag(p))>1e-14*sqrt(real(p.*conj(p)))); p=[p conj(a)]; else, p=[p conj(p)]; end
k=real(prod(-p)/prod(-z)); if ~mod(n,2), k=k/sqrt(1+e2); end
end
function u = asc1(w,m)
f=@(x)scv(x,1-m)-w; a=0; b=ellipke(1-m)*(1-1e-15); for i=1:200, c=(a+b)/2; if f(c)<0, a=c; else, b=c; end, end, u=(a+b)/2;
end
function v = scv(x,m)
[s,c]=ellipj(x,m); v=s/c;
end
function varargout = iird(z,p,k,w,varargin)
an=false; ty=''; for i=1:numel(varargin), if strcmp(varargin{i},'s'), an=true; else, ty=varargin{i}; end, end, if isempty(ty), if isscalar(w), ty='low'; else, ty='bandpass'; end, end
if ~an, if any(w<=0|w>=1), error('Kesim frekansı 0 ile 1 arasında olmalı (Nyquist''e göre).'); end, u=4*tan(pi*w/2); else, u=w; end, z=z(:); p=p(:); d=numel(p)-numel(z);
switch ty, case 'low', z=z*u; p=p*u; k=k*u^d; case 'high', k=k*real(prod(-z)/prod(-p)); z=[u./z;zeros(d,1)]; p=u./p;
case 'bandpass', bw=u(2)-u(1); w0=sqrt(u(1)*u(2)); a=z*bw/2; b=p*bw/2; z=[a+sqrt(a.^2-w0^2);a-sqrt(a.^2-w0^2);zeros(d,1)]; p=[b+sqrt(b.^2-w0^2);b-sqrt(b.^2-w0^2)]; k=k*bw^d;
case 'stop', bw=u(2)-u(1); w0=sqrt(u(1)*u(2)); k=k*real(prod(-z)/prod(-p)); a=(bw/2)./z; b=(bw/2)./p; z=[a+sqrt(a.^2-w0^2);a-sqrt(a.^2-w0^2);repmat([1i*w0;-1i*w0],d,1)]; p=[b+sqrt(b.^2-w0^2);b-sqrt(b.^2-w0^2)]; end
if ~an, d=numel(p)-numel(z); k=k*real(prod(4-z)/prod(4-p)); z=[(4+z)./(4-z);-ones(d,1)]; p=(4+p)./(4-p); end
if nargout>=3, varargout={z,p,k}; if nargout==4, [A,B,C,D]=tf2ss(k*real(poly(z)),real(poly(p))); varargout={A,B,C,D}; end, else, a=real(poly(p)); b=k*real(poly(z)); b=[zeros(1,numel(a)-numel(b)) b]; varargout={b,a}; end
end
function [n,wn] = buttord(wp,ws,rp,rs,varargin)
[wa,sp]=ordw(wp,ws,varargin{:}); n=ceil(log10((10^(rs/10)-1)/(10^(rp/10)-1))/(2*log10(wa))); w0=wa/(10^(rs/10)-1)^(1/(2*n));
if isscalar(wp), P=tan(pi*wp/2); if wp<ws, wn=w0*P; else, wn=P/w0; end, wn=2/pi*atan(wn); else, P=tan(pi*wp/2); if wp(1)>ws(1), v=[-w0 w0]*(P(2)-P(1))/2+sqrt(w0^2/4*(P(2)-P(1))^2+P(1)*P(2)); else, v=((P(2)-P(1))*[-1 1]/w0/2+sqrt((P(2)-P(1))^2/(4*w0^2)+P(1)*P(2))); end, wn=2/pi*atan(sort(abs(v))); end
end
function [n,wn] = cheb1ord(wp,ws,rp,rs,varargin)
wa=ordw(wp,ws,varargin{:}); n=ceil(acosh(sqrt((10^(rs/10)-1)/(10^(rp/10)-1)))/acosh(wa)); wn=wp;
end
function [n,wn] = cheb2ord(wp,ws,rp,rs,varargin)
n=cheb1ord(wp,ws,rp,rs); wn=ws;
end
function [n,wn] = ellipord(wp,ws,rp,rs,varargin)
wa=ordw(wp,ws,varargin{:}); k=(1/wa)^2; m=(10^(rp/10)-1)/(10^(rs/10)-1); n=ceil(ellipke(k)*ellipke(1-m)/(ellipke(1-k)*ellipke(m))); wn=wp;
end
function [wa,s] = ordw(wp,ws,varargin)
s=1; if ~isempty(varargin), P=wp; S=ws; else, P=tan(pi*wp/2); S=tan(pi*ws/2); end
if isscalar(P), if P<S, wa=S/P; else, wa=P/S; end, elseif P(1)>S(1), wa=min(abs((S.^2-P(1)*P(2))./(S*(P(1)-P(2))))); else, wa=min(abs(S*(P(1)-P(2))./(S.^2-P(1)*P(2)))); end
end
function [bz,az] = bilinear(b,a,fs,varargin)
z=roots(b); p=roots(a); k=b(find(b,1))/a(find(a,1)); c=2*fs; d=numel(p)-numel(z); kz=k*real(prod(c-z)/prod(c-p)); bz=kz*real(poly([(c+z)./(c-z);-ones(d,1)])); az=real(poly((c+p)./(c-p)));
end
function [y,h] = resample(x,p,q,varargin)
[p,q]=rat(p/q,1e-12); y=x; h=1; if p==1&&q==1, return, end, t=isrow(x); if t, x=x(:); end, m=max(p,q); N=10; if ~isempty(varargin), N=varargin{1}; end, L=N*m; h=p*fir1(2*L,1/m,kaiser(2*L+1,5)); n=ceil(size(x,1)*p/q); y=zeros(n,size(x,2)); nx=size(x,1);
for c=1:size(x,2), v=x(:,c); for i=1:n, u=(i-1)*q; k0=max(0,ceil((u-L)/p)); k1=min(nx-1,floor((u+L)/p)); k=k0:k1; y(i,c)=h(u-k*p+L+1)*v(k+1); end, end, if t, y=y.'; end
end
function y = decimate(x,r,varargin)
if r==1, y=x; return, end
if any(cellfun(@(v)ischar(v)&&strcmp(v,'fir'),varargin)), b=fir1(30,1/r); y=filtfilt(b,1,x); else, n=8; if ~isempty(varargin)&&isnumeric(varargin{1}), n=varargin{1}; end, [b,a]=cheby1(n,0.05,0.8/r); y=filtfilt(b,a,x); end, y=y(1:r:end);
end
function y = interp(x,r,varargin)
y=resample(x,r,1);
end
function y = upsample(x,n,ph)
if nargin<3, ph=0; end, if isvector(x), y=zeros(1,numel(x)*n); y(1+ph:n:end)=x; if iscolumn(x), y=y.'; end, else, y=zeros(size(x,1)*n,size(x,2)); y(1+ph:n:end,:)=x; end
end
function y = fftfilt(b,x,varargin)
t=isrow(x); x=x(:); n=numel(x)+numel(b)-1; N=2^nextpow2(n); y=real(ifft(fft(b(:),N).*fft(x,N))); y=y(1:numel(x)); if t, y=y.'; end
end
function y = cconv(a,b,n)
if nargin<3, n=numel(a)+numel(b)-1; end, w=@(v)accumarray(mod((0:numel(v)-1)',n)+1,v(:),[n 1]); y=ifft(fft(w(a)).*fft(w(b))); if isreal(a)&&isreal(b), y=real(y); end, if isrow(a), y=y.'; end
end
function Y = lagmatrix(x,l)
if isvector(x), x=x(:); end, n=size(x,1); Y=[]; for k=l(:)', q=nan(size(x)); if k>=0, q(k+1:n,:)=x(1:n-k,:); else, q(1:n+k,:)=x(1-k:n,:); end, Y=[Y q]; end
end
function varargout = spectrogram(x,w,nv,nf,fs,varargin)
x=x(:); n=numel(x); if nargin<2||isempty(w), L=floor(n/4.5); w=hamming(L); elseif isscalar(w), w=hamming(w); end, w=w(:); L=numel(w); if nargin<3||isempty(nv), nv=floor(L/2); end, if nargin<4||isempty(nf), nf=max(256,2^nextpow2(L)); end, if nargin<5||isempty(fs)||ischar(fs), fs=2*pi; end
h=L-nv; K=floor((n-nv)/h); if isscalar(nf), N=nf; else, N=max(256,2^nextpow2(L)); end, I=(1:L)'+(0:K-1)*h; X=reshape(x(I),L,K).*w; if L>N, error('spectrogram: nfft pencere boyundan küçük olamaz.'); end, S=fft(X,N); if isreal(x), M=floor(N/2)+1; S=S(1:M,:); else, M=N; end, f=(0:M-1)'*fs/N; t=((0:K-1)*h+L/2)/fs; P=abs(S).^2/(fs*sum(w.^2)); if isreal(x), e=2:M; if mod(N,2)==0, e=2:M-1; end, P(e,:)=2*P(e,:); end
if nargout==0, imagesc(t,f,10*log10(P+realmin)); axis xy; colorbar; xlabel('Zaman (s)'); ylabel('Frekans (Hz)'); varargout={}; else, varargout={S,f,t,P}; end
end
function varargout = stft(x,varargin)
fs=2*pi; w=hann(128,'periodic'); nv=[]; N=[]; i=1; if nargin>1&&isnumeric(varargin{1}), fs=varargin{1}; i=2; end, rg='centered'; while i<numel(varargin), switch lower(varargin{i}), case 'window', w=varargin{i+1}; case 'overlaplength', nv=varargin{i+1}; case 'fftlength', N=varargin{i+1}; case 'frequencyrange', rg=varargin{i+1}; end, i=i+2; end
w=w(:); L=numel(w); if isempty(nv), nv=floor(0.75*L); end, if isempty(N), N=max(128,L); end, x=x(:); h=L-nv; K=floor((numel(x)-nv)/h); X=reshape(x((1:L)'+(0:K-1)*h),L,K).*w; S=fft(X,N); f=(0:N-1)'*fs/N; t=((0:K-1)'*h+L/2)/fs;
if strcmp(rg,'centered'), if mod(N,2), S=fftshift(S,1); f=(-(N-1)/2:(N-1)/2)'*fs/N; else, S=circshift(S,N/2-1,1); f=(-N/2+1:N/2)'*fs/N; end, elseif strcmp(rg,'onesided'), M=floor(N/2)+1; S=S(1:M,:); f=f(1:M); end
varargout={S,f,t}; if nargout==0, imagesc(t,f,20*log10(abs(S)+realmin)); axis xy; colorbar; varargout={}; end
end
function [x,t] = istft(S,varargin)
fs=2*pi; w=hann(128,'periodic'); nv=[]; N=size(S,1); i=1; if nargin>1&&isnumeric(varargin{1}), fs=varargin{1}; i=2; end, rg='centered'; while i<numel(varargin), switch lower(varargin{i}), case 'window', w=varargin{i+1}; case 'overlaplength', nv=varargin{i+1}; case 'frequencyrange', rg=varargin{i+1}; end, i=i+2; end
w=w(:); L=numel(w); if isempty(nv), nv=floor(0.75*L); end, if strcmp(rg,'centered'), if mod(N,2), S=ifftshift(S,1); else, S=circshift(S,-(N/2-1),1); end, end, h=L-nv; K=size(S,2); X=ifft(S); X=X(1:L,:); x=zeros(nv+K*h,1); d=x; for k=1:K, q=(k-1)*h+(1:L); x(q)=x(q)+X(:,k).*w; d(q)=d(q)+w.^2; end, d(d<1e-10)=1; x=x./d; if max(abs(imag(x)))<1e-10*max(abs(x)), x=real(x); end, t=(0:numel(x)-1)'/fs;
end
function D = dftmtx(n)
D = fft(eye(n));
end
function y = dct2(x)
y = dct(dct(x).').';
end
function y = idct2(x)
y = idct(idct(x).').';
end
function X = czt(x,m,w,a)
x=x(:); n=numel(x); if nargin<2, m=n; end, if nargin<3, w=exp(-2i*pi/m); end, if nargin<4, a=1; end, k=(-(n-1):max(m-1,n-1))'; c=w.^(k.^2/2); N=2^nextpow2(m+n-1); y=x.*a.^(-(0:n-1)').*c(n:2*n-1); g=ifft(fft(y,N).*fft(1./c(1:m+n-1),N)); X=g(n:n+m-1).*c(n:n+m-1);
end
function y = rceps(x)
y = real(ifft(log(abs(fft(x)))));
end
function y = cceps(x)
X=fft(x(:)); n=numel(X); p=unwrap(angle(X)); q=round(p(floor(n/2)+1)/pi); p=p-pi*q*(0:n-1)'/floor(n/2); y=real(ifft(log(abs(X))+1i*p)); if isrow(x), y=y.'; end
end
function [a,e] = levinson(r,n)
r=r(:); if nargin<2, n=numel(r)-1; end, a=1; e=real(r(1)); for k=1:n, g=-(r(k+1:-1:2).'*a(:))/e; a=[a 0]+g*[0 fliplr(conj(a))]; e=e*(1-abs(g)^2); end
end
function [a,e] = lpc(x,p)
x=x(:); m=numel(x); if nargin<2, p=m-1; end, r=xcorr(x,p); [a,e]=levinson(r(p+1:end)/m,p);
end
function [a,e] = aryule(x,p)
x=x(:); r=xcorr(x,p,'biased'); [a,e]=levinson(r(p+1:end),p);
end
function [a,e] = arburg(x,p)
x=x(:); n=numel(x); f=x; b=x; a=1; e=x'*x/n; for k=1:p, u=f(2:end); v=b(1:end-1); g=-2*(v'*u)/(u'*u+v'*v); f=u+g*v; b=v+g'*u; a=[a 0]+g*[0 fliplr(conj(a))]; e=e*(1-abs(g)^2); end
end
function varargout = pburg(x,p,nf,fs)
if nargin<3||isempty(nf), nf=256; end, if nargin<4, fs=2*pi; end, [a,e]=arburg(x,p); [h,w]=freqz(1,a,(0:nf/2)'/nf*fs,fs); P=2*e*abs(h).^2/fs; P([1 end])=P([1 end])/2; varargout={P,w}; if nargout==0, plot(w,10*log10(P)); grid on; varargout={}; end
end
function varargout = pyulear(x,p,nf,fs)
if nargin<3||isempty(nf), nf=256; end, if nargin<4, fs=2*pi; end, [a,e]=aryule(x,p); [h,w]=freqz(1,a,(0:nf/2)'/nf*fs,fs); P=2*e*abs(h).^2/fs; P([1 end])=P([1 end])/2; varargout={P,w}; if nargout==0, plot(w,10*log10(P)); grid on; varargout={}; end
end
function d = finddelay(x,y,m)
x=x(:); y=y(:); n=max(numel(x),numel(y)); x(end+1:n)=0; y(end+1:n)=0; [c,l]=xcorr(y,x); [v,i]=max(abs(c)); if v==0, d=0; else, d=l(i); end
end
function [xa,ya,d] = alignsignals(x,y,varargin)
d=finddelay(x,y); xa=x; ya=y; if d>0, xa=[zeros(d,1);x(:)]; if isrow(x), xa=xa.'; end, elseif d<0, ya=[zeros(-d,1);y(:)]; if isrow(y), ya=ya.'; end, end
end
function [d,ix,iy] = dtw(x,y,varargin)
x=x(:)'; y=y(:)'; n=numel(x); m=numel(y); D=inf(n+1,m+1); D(1,1)=0; for i=1:n, c=abs(x(i)-y); for j=1:m, D(i+1,j+1)=c(j)+min([D(i,j) D(i,j+1) D(i+1,j)]); end, end, d=D(end,end);
if nargout>1, i=n; j=m; ix=i; iy=j; while i>1||j>1, [~,k]=min([D(i,j) D(i,j+1) D(i+1,j)]); if k<3, i=i-1; end, if k~=2, j=j-1; end, i=max(1,i); j=max(1,j); ix=[i ix]; iy=[j iy]; end, end
end
function f = meanfreq(x,fs)
[P,w]=periodogram(x,[],[],fs); f=sum(P.*w)/sum(P);
end
function f = medfreq(x,fs)
[P,w]=periodogram(x,[],[],fs); c=cumsum(P); f=w(find(c>=c(end)/2,1));
end
function [bw,lo,hi,pw] = obw(x,fs)
[P,w]=periodogram(x,[],[],fs); c=cumtrapz(w,P); t=c(end); [c,i]=unique(c); w=w(i); lo=interp1(c,w,0.005*t); hi=interp1(c,w,0.995*t); bw=hi-lo; pw=0.99*t;
end
function s = sfdr(x,fs)
if nargin<2, fs=1; end, x=x(:)-mean(x); P=abs(fft(x.*kaiser(numel(x),38))).^2; P=P(1:floor(end/2)+1); [m,i]=max(P); a=i; while a>1&&P(a-1)<P(a), a=a-1; end, b=i; while b<numel(P)&&P(b+1)<P(b), b=b+1; end, P(a:b)=0; s=10*log10(m/max(P));
end
function [r,lt,ut] = risetime(x,fs)
[r,lt,ut]=trst(x(:),fs,1);
end
function [r,lt,ut] = falltime(x,fs)
[r,lt,ut]=trst(-x(:),fs,1);
end
function [r,lt,ut] = trst(x,fs,~)
if nargin<2, fs=1; end, v=statelevels(x); a=v(1)+0.1*diff(v); b=v(1)+0.9*diff(v); r=[]; lt=[]; ut=[]; k=1; n=numel(x); while k<n, i=find(x(k:n-1)<=a&x(k+1:n)>a,1); if isempty(i), break, end, i=i+k-1; j=find(x(i:n-1)<=b&x(i+1:n)>b,1); if isempty(j), break, end, j=j+i-1; t1=i+(a-x(i))/(x(i+1)-x(i)); t2=j+(b-x(j))/(x(j+1)-x(j)); lt(end+1,1)=(t1-1)/fs; ut(end+1,1)=(t2-1)/fs; r(end+1,1)=(t2-t1)/fs; k=j+1; end
end
function v = statelevels(x,n)
if nargin<2, n=100; end, x=x(:); lo=min(x); hi=max(x); e=linspace(lo,hi,n+1); h=histcounts(x,e); c=(e(1:end-1)+e(2:end))/2; m=floor(n/2); [~,i]=max(h(1:m)); [~,j]=max(h(m+1:end)); v=[c(i) c(m+j)];
end
function [c,hist,edges] = rainflow(x,varargin)
x=x(:); d=diff(x); x=x([true;d~=0]); d=sign(diff(x)); x=x([true;d(1:end-1)~=d(2:end);true]); s=[]; id=[]; c=zeros(0,5);
for i=1:numel(x), s(end+1)=x(i); id(end+1)=i; while numel(s)>=3, X=abs(s(end)-s(end-1)); Y=abs(s(end-1)-s(end-2)); if X<Y, break, end, if numel(s)==3, c(end+1,:)=[0.5 Y (s(1)+s(2))/2 id(1) id(2)]; s(1)=[]; id(1)=[]; else, c(end+1,:)=[1 Y (s(end-1)+s(end-2))/2 id(end-2) id(end-1)]; s(end-2:end-1)=[]; id(end-2:end-1)=[]; end, end, end
for i=1:numel(s)-1, c(end+1,:)=[0.5 abs(s(i+1)-s(i)) (s(i)+s(i+1))/2 id(i) id(i+1)]; end
if nargout>1, edges=linspace(0,max(c(:,2)),11)'; k=discretize(c(:,2),edges); hist=accumarray(k,c(:,1),[10 1]); end
end
function y = medfilt2(x,s)
if nargin<2, s=[3 3]; end, [m,n]=size(x); p=floor(s/2); X=padarray(x,p,0); y=zeros(m,n); for i=1:m, for j=1:n, q=X(i:i+s(1)-1,j:j+s(2)-1); y(i,j)=median(q(:)); end, end
end
function w = barthannwin(n)
t=(0:n-1)'/(n-1)-0.5; w=0.62-0.48*abs(t)+0.38*cos(2*pi*t);
end
function w = nuttallwin(n,varargin)
t=2*pi*(0:n-1)'/(n-1); w=0.3635819-0.4891775*cos(t)+0.1365995*cos(2*t)-0.0106411*cos(3*t);
end
function w = blackmanharris(n,varargin)
t=2*pi*(0:n-1)'/(n-1); w=0.35875-0.48829*cos(t)+0.14128*cos(2*t)-0.01168*cos(3*t);
end
function w = bohmanwin(n)
t=abs(2*(0:n-1)'/(n-1)-1); w=(1-t).*cos(pi*t)+sin(pi*t)/pi; w([1 end])=0;
end
function w = parzenwin(n)
k=(-(n-1)/2:(n-1)/2)'; a=abs(k)/(n/2); w=zeros(n,1); i=abs(k)<=(n-1)/4; w(i)=1-6*a(i).^2+6*a(i).^3; w(~i)=2*(1-a(~i)).^3;
end
function w = chebwin(n,r)
if nargin<2, r=100; end, N=n-1; b=cosh(acosh(10^(r/20))/N); k=0:n-1; x=b*cos(pi*k/n); p=zeros(1,n); i=x>1; p(i)=cosh(N*acosh(x(i))); i=x<-1; p(i)=(2*mod(n,2)-1)*cosh(N*acosh(-x(i))); i=abs(x)<=1; p(i)=cos(N*acos(x(i))); if mod(n,2), w=real(fft(p)); m=(n+1)/2; w=[w(m:-1:2) w(1:m)]; else, p=p.*exp(1i*pi/n*k); w=real(fft(p)); m=n/2+1; w=[w(m:-1:2) w(2:m)]; end, w=w(:)/max(w);
end
function b = enbw(w,fs)
if nargin<2, fs=numel(w); end, b=fs*sum(w(:).^2)/sum(w(:))^2;
end
function w = window(f,n,varargin)
w=f(n,varargin{:});
end
function y = diric(x,n)
y=sin(n*x/2)./(n*sin(x/2)); k=abs(sin(x/2))<1e-12; y(k)=(-1).^(round(x(k)/(2*pi))*(n-1));
end
function y = vco(x,f,fs)
if isscalar(f), y=cos(2*pi*f*(0:numel(x)-1)'/fs+2*pi*cumsum(x(:))*f/fs); else, c=mean(f); y=cos(2*pi*cumsum(c+x(:)*(f(2)-f(1))/2)/fs); end, if isrow(x), y=y.'; end
end
function y = modulate(x,fc,fs,m,k)
if nargin<4, m='am'; end, t=(0:numel(x)-1)'/fs; if isrow(x), t=t.'; end, switch m, case {'am','amdsb-sc'}, y=x.*cos(2*pi*fc*t); case 'amdsb-tc', if nargin<5, k=min(x(:)); end, y=(x-k).*cos(2*pi*fc*t); case 'fm', if nargin<5, k=(fc/fs)*2*pi/max(abs(x(:))); end, y=cos(2*pi*fc*t+k*cumsum(x)); case 'pm', if nargin<5, k=pi/max(abs(x(:))); end, y=cos(2*pi*fc*t+k*x); end
end
function f = isstable(b,a)
if nargin<2, if isobject(b), f=all(real(pole(b))<0); if b.Ts>0, f=all(abs(pole(b))<1); end, return, end, a=1; end, f=all(abs(roots(a))<1);
end
function f = isminphase(b,a)
if nargin<2, a=1; end, f=all(abs(roots(b))<=1)&&all(abs(roots(a))<=1);
end
function varargout = sgolay(k,f)
m=(f-1)/2; S=(-m:m)'.^(0:k); G=S/(S'*S); varargout={G*S',G};
end
function [cfs,f] = cwt(x,varargin)
fs=1; if nargin>1, for i=1:numel(varargin), if isnumeric(varargin{i})&&isscalar(varargin{i}), fs=varargin{i}; break, end, end, end
x=x(:); n=numel(x); g=3; b=20; w0=(b/g)^(1/g); nv=10; s0=2; N=floor(nv*log2(n/(2*sqrt(2*g*b)/w0*s0/2)));  s=s0*2.^((0:max(1,N))/nv); X=fft(x-mean(x)); w=2*pi*(0:n-1)'/n; w(w>pi)=0; cfs=zeros(numel(s),n); f=w0./(2*pi*s)'*fs; for i=1:numel(s), q=s(i)*w; H=zeros(n,1); k=q>0; H(k)=2*exp(-w0^b/g*0+b*log(q(k)/w0)-(q(k).^g-w0^g)*b/(g*w0^g)); cfs(i,:)=ifft(X.*H).'; end
if nargout==0, imagesc((0:n-1)/fs,1:numel(f),abs(cfs)); colorbar; k=round(linspace(1,numel(f),8)); yticks(k); yticklabels(compose('%.4g',f(k))); xlabel('Zaman (s)'); ylabel('Frekans (Hz)'); end
end
function [n,d] = numden(varargin)
error('numden: Symbolic Math Toolbox desteklenmiyor.');
end
`;
  LIB.ctrl = String.raw`
classdef tf
  properties
    num = 1
    den = 1
    Ts = 0
  end
  methods
    function o = tf(n,d,Ts)
      if nargin==0, return, end
      if isa(n,'tf'), o=n; return, end
      if isa(n,'ss'), [o.num,o.den]=ss2tf(n.A,n.B,n.C,n.D); o.Ts=n.Ts; o=o.norm_; return, end
      if ischar(n)||isstring(n), if strcmp(n,'s'), o.num=[1 0]; else, o.num=[1 0]; o.Ts=1; if nargin>1, o.Ts=d; end, end, return, end
      o.num=n(:).'; if nargin>1, o.den=d(:).'; end, if nargin>2, o.Ts=Ts; end, o=o.norm_;
    end
    function o = norm_(o)
      n=o.num; d=o.den; i=find(abs(n)>1e-14*max(abs(n)),1); if isempty(i), n=0; else, n=n(i:end); end, i=find(abs(d)>1e-14*max(abs(d)),1); if isempty(i), error('tf: payda sıfır olamaz.'); end, d=d(i:end); o.num=n; o.den=d;
    end
    function o = plus(a,b)
      [a,b]=tf.two(a,b); o=a; o.num=tf.pad(conv(a.num,b.den),conv(b.num,a.den)); o.den=conv(a.den,b.den); if isequal(a.den,b.den), o.num=tf.pad(a.num,b.num); o.den=a.den; end, o=o.norm_;
    end
    function o = uminus(a)
      o=a; o.num=-a.num;
    end
    function o = minus(a,b)
      o=plus(a,uminus(tf(b)));
    end
    function o = mtimes(a,b)
      [a,b]=tf.two(a,b); o=a; o.num=conv(a.num,b.num); o.den=conv(a.den,b.den);
    end
    function o = times(a,b)
      o=mtimes(a,b);
    end
    function o = mrdivide(a,b)
      [a,b]=tf.two(a,b); o=a; o.num=conv(a.num,b.den); o.den=conv(a.den,b.num); o=o.norm_;
    end
    function o = rdivide(a,b)
      o=mrdivide(a,b);
    end
    function o = inv(a)
      o=mrdivide(1,a);
    end
    function o = mpower(a,n)
      o=tf(1); o.Ts=a.Ts; for k=1:abs(n), o=o*a; end, if n<0, o=1/o; end
    end
    function o = power(a,n)
      o=mpower(a,n);
    end
    function disp(o)
      v='s'; if o.Ts, v='z'; end, a=tf.ps(o.num,v); b=tf.ps(o.den,v); w=max(numel(a),numel(b)); fprintf('  %s%s\n  %s\n  %s%s\n',blanks(floor((w-numel(a))/2)),a,repmat('-',1,w),blanks(floor((w-numel(b))/2)),b); if o.Ts, fprintf('\nÖrnekleme süresi: %g s\nAyrık zamanlı aktarım fonksiyonu.\n',o.Ts); else, fprintf('\nSürekli zamanlı aktarım fonksiyonu.\n'); end
    end
    function varargout = tfdata(o,varargin)
      if nargin>1, varargout={o.num,o.den,o.Ts}; else, varargout={{o.num},{o.den},o.Ts}; end
    end
  end
  methods (Static)
    function [a,b] = two(a,b)
      a=tf(a); b=tf(b); if a.Ts==0, a.Ts=b.Ts; else, b.Ts=a.Ts; end
    end
    function r = pad(p,q)
      n=max(numel(p),numel(q)); r=[zeros(1,n-numel(p)) p]+[zeros(1,n-numel(q)) q];
    end
    function s = ps(p,v)
      s=''; n=numel(p)-1; for k=0:n, c=p(k+1); if c==0&&n>0, continue, end, e=n-k; a=sprintf('%.4g',abs(c)); if e>0&&abs(c)==1, a=''; elseif e>0, a=[a ' ']; end, if e==1, a=[a v]; elseif e>1, a=[a v '^' num2str(e)]; end, if isempty(s), if c<0, a=['-' a]; end, s=a; elseif c<0, s=[s ' - ' a]; else, s=[s ' + ' a]; end, end, if isempty(s), s='0'; end
    end
  end
end
classdef ss
  properties
    A = []
    B = []
    C = []
    D = 0
    Ts = 0
  end
  methods
    function o = ss(A,B,C,D,Ts)
      if nargin==0, return, end
      if isa(A,'ss'), o=A; return, end
      if isa(A,'tf'), [o.A,o.B,o.C,o.D]=tf2ss(A.num,A.den); o.Ts=A.Ts; return, end
      if nargin==1, o.D=A; return, end
      if nargin<4, D=0; end
      if isscalar(D)&&D==0, D=zeros(size(C,1),size(B,2)); end
      if size(A,1)~=size(A,2)||size(B,1)~=size(A,1)||size(C,2)~=size(A,1), error('ss: A, B, C, D boyutları uyuşmuyor.'); end
      o.A=A; o.B=B; o.C=C; o.D=D; if nargin>4, o.Ts=Ts; end
    end
    function o = mtimes(a,b)
      o=ss(tf(a)*tf(b));
    end
    function o = plus(a,b)
      o=ss(tf(a)+tf(b));
    end
    function varargout = ssdata(o)
      varargout={o.A,o.B,o.C,o.D,o.Ts};
    end
    function disp(o)
      A=o.A, B=o.B, C=o.C, D=o.D
      if o.Ts, fprintf('Örnekleme süresi: %g s\nAyrık zamanlı durum uzayı modeli.\n',o.Ts); else, fprintf('Sürekli zamanlı durum uzayı modeli.\n'); end
    end
  end
end
function [A,B,C,D] = tf2ss(b,a)
a=a(:).'; b=b(:).'; b=b/a(1); a=a/a(1); n=numel(a)-1; b=[zeros(1,n+1-numel(b)) b]; D=b(1); if n==0, A=zeros(0,0); B=zeros(0,1); C=zeros(1,0); return, end, A=[-a(2:end);eye(n-1,n)]; B=[1;zeros(n-1,1)]; C=b(2:end)-D*a(2:end);
end
function [b,a] = ss2tf(A,B,C,D,iu)
if nargin<5, iu=1; end, B=B(:,iu); D=D(:,iu); a=real(poly(A)); if isempty(A), a=1; end, for i=1:size(C,1), if isempty(A), b=D; else, b(i,:)=real(poly(A-B*C(i,:)))+(D(i)-1)*a; end, end
end
function [z,p,k] = ss2zp(A,B,C,D,varargin)
[b,a]=ss2tf(A,B,C,D); b(abs(b)<1e-12*max(abs(b)))=0; i=find(b,1); z=roots(b(i:end)); p=roots(a); k=b(i)/a(1);
end
function s = zpk(z,p,k,Ts)
if nargin==1, s=tf(z); return, end, s=tf(k*real(poly(z)),real(poly(p))); if nargin>3, s.Ts=Ts; end
end
function s = filt(b,a,Ts)
if nargin<3, Ts=1; end, n=max(numel(a),numel(b)); s=tf([b zeros(1,n-numel(b))],[a zeros(1,n-numel(a))],Ts);
end
function [z,p,k] = zpkdata(s,varargin)
s=tf(s); z=roots(s.num); p=roots(s.den); k=s.num(1)/s.den(1); if nargin<2, z={z}; p={p}; end
end
function p = pole(s)
if isa(s,'ss'), p=eig(s.A); else, p=roots(s.den); end
end
function z = zero(s)
s=tf(s); z=roots(s.num);
end
function z = tzero(s)
z=zero(s);
end
function k = dcgain(s)
s=tf(s); if s.Ts, k=polyval(s.num,1)/polyval(s.den,1); else, k=polyval(s.num,0)/polyval(s.den,0); end
end
function varargout = damp(s)
p=pole(s); q=p; if s.Ts, q=log(p)/s.Ts; end, w=abs(q); z=-real(q)./w; z(w==0)=-1; [w,i]=sort(w); z=z(i); p=p(i); if nargout==0, fprintf('   Kutup                    Sönüm        Frekans (rad/s)\n'); for k=1:numel(p), fprintf('  %10.4g %+10.4gi   %10.4g   %10.4g\n',real(p(k)),imag(p(k)),z(k),w(k)); end, else, varargout={w,z,p}; end
end
function o = feedback(a,b,sg)
if nargin<2, b=1; end, if nargin<3, sg=-1; end, [a,b]=tf.two(a,b); o=a; o.num=conv(a.num,b.den); o.den=tf.pad(conv(a.den,b.den),-sg*conv(a.num,b.num)); o=o.norm_;
end
function o = series(a,b)
o=tf(a)*tf(b);
end
function o = parallel(a,b)
o=tf(a)+tf(b);
end
function o = minreal(s,tol)
if nargin<2, tol=sqrt(eps); end, o=tf(s); z=roots(o.num); p=roots(o.den); k=o.num(1)/o.den(1); i=1; while i<=numel(z), [d,j]=min(abs(p-z(i))); if ~isempty(d)&&d<=tol*max(1,abs(z(i))), p(j)=[]; z(i)=[]; else, i=i+1; end, end, o.num=k*real(poly(z)); o.den=real(poly(p));
end
function o = c2d(s,Ts,m)
if nargin<3, m='zoh'; end, w=isa(s,'tf'); q=ss(s); n=size(q.A,1); switch lower(m), case 'zoh', M=expm([q.A q.B;zeros(size(q.B,2),n+size(q.B,2))]*Ts); o=ss(M(1:n,1:n),M(1:n,n+1:end),q.C,q.D,Ts); case {'tustin','bilinear'}, I=eye(n); V=inv(I-q.A*Ts/2); o=ss(V*(I+q.A*Ts/2),V*q.B*sqrt(Ts),sqrt(Ts)*q.C*V,q.D+q.C*V*q.B*Ts/2,Ts); otherwise, error('c2d: yöntem zoh ya da tustin olmalı.'); end, if w, o=tf(o); end
end
function o = d2c(s,m)
if nargin<2, m='zoh'; end, w=isa(s,'tf'); q=ss(s); n=size(q.A,1); T=q.Ts; if strcmp(m,'zoh'), M=real(logm([q.A q.B;zeros(size(q.B,2),n) eye(size(q.B,2))]))/T; o=ss(M(1:n,1:n),M(1:n,n+1:end),q.C,q.D); else, I=eye(n); V=inv(I+q.A); A=2/T*(q.A-I)*V; o=ss(A,2/sqrt(T)*V*q.B,2/sqrt(T)*q.C*V,q.D-q.C*V*q.B); end, if w, o=tf(o); end
end
function [H,w] = freqresp(s,w)
if isa(s,'ss')&&size(s.B,2)*size(s.C,1)>1, z=1i*w; if s.Ts, z=exp(z*s.Ts); end, H=zeros(size(s.C,1),size(s.B,2),numel(w)); for k=1:numel(w), H(:,:,k)=s.C*((z(k)*eye(size(s.A))-s.A)\s.B)+s.D; end, return, end
s=tf(s); z=1i*w(:); if s.Ts, z=exp(z*s.Ts); end, H=polyval(s.num,z)./polyval(s.den,z);
end
function H = evalfr(s,z)
s=tf(s); H=polyval(s.num,z)/polyval(s.den,z);
end
function w = awr(s,w)
if nargin>1&&~isempty(w), if iscell(w), w=logspace(log10(w{1}),log10(w{2}),400)'; end, w=w(:); return, end
q=[pole(s);zero(s)]; if s.Ts, q=log(q)/s.Ts; end, a=abs(q); a=a(a>1e-8&isfinite(a)); if isempty(a), a=1; end, lo=10^floor(log10(min(a))-1); hi=10^ceil(log10(max(a))+1); if s.Ts, hi=pi/s.Ts; end, w=logspace(log10(lo),log10(hi),400)'; for r=q.', if imag(r)>0, w=[w;linspace(0.8*abs(r),1.2*abs(r),60)']; end, end, w=sort(w(w<=hi));
end
function varargout = bode(varargin)
S={}; w=[]; n={}; for i=1:nargin, if isobject(varargin{i}), S{end+1}=varargin{i}; elseif ~ischar(varargin{i}), w=varargin{i}; end, end
if nargout, W=awr(S{1},w); H=freqresp(S{1},W); varargout={reshape(abs(H),1,1,[]),reshape(unwrap(angle(H))*180/pi,1,1,[]),W}; return, end
for i=1:numel(S), W=awr(S{i},w); H=freqresp(S{i},W); subplot(2,1,1); if i>1, hold on; end, semilogx(W,20*log10(abs(H))); subplot(2,1,2); if i>1, hold on; end, semilogx(W,unwrap(angle(H))*180/pi); end
subplot(2,1,1); grid on; ylabel('Genlik (dB)'); title('Bode diyagramı'); subplot(2,1,2); grid on; ylabel('Faz (derece)'); xlabel('Frekans (rad/s)'); varargout={};
end
function varargout = bodeplot(varargin)
bode(varargin{:}); varargout={};
end
function varargout = bodemag(s,w)
if nargin<2, w=[]; end, W=awr(s,w); semilogx(W,20*log10(abs(freqresp(s,W)))); grid on; ylabel('Genlik (dB)'); xlabel('Frekans (rad/s)'); varargout={};
end
function varargout = nyquist(s,w)
if nargin<2, w=[]; end, W=awr(s,w); H=freqresp(s,W); if nargout, varargout={real(H),imag(H),W}; return, end, plot(real(H),imag(H),'b'); hold on; plot(real(H),-imag(H),'b--'); plot(-1,0,'r+'); hold off; grid on; xlabel('Gerçel'); ylabel('Sanal'); title('Nyquist'); varargout={};
end
function varargout = pzmap(s)
p=pole(s); z=zero(s); if nargout, varargout={p,z}; return, end, plot(real(p),imag(p),'bx','MarkerSize',9); hold on; plot(real(z),imag(z),'ro'); xline(0,':'); yline(0,':'); hold off; grid on; xlabel('Gerçel eksen'); ylabel('Sanal eksen'); title('Kutup-sıfır haritası'); varargout={};
end
function varargout = rlocus(s,k)
s=tf(s); if nargin<2, k=[0 logspace(-3,4,400)]; end, n=numel(s.den)-1; R=zeros(n,numel(k)); for i=1:numel(k), r=roots(tf.pad(s.den,k(i)*s.num)); r=[r;inf(n-numel(r),1)]; if i>1, q=R(:,i-1); o=r; for j=1:n, [~,m]=min(abs(o-q(j))); R(j,i)=o(m); o(m)=[]; end, else, R(:,i)=r; end, end
if nargout, varargout={R,k}; return, end, plot(real(R.'),imag(R.')); hold on; p=pole(s); z=zero(s); plot(real(p),imag(p),'kx'); plot(real(z),imag(z),'ko'); xline(0,':'); hold off; grid on; xlabel('Gerçel eksen'); ylabel('Sanal eksen'); title('Kök yer eğrisi'); varargout={};
end
function varargout = margin(s)
W=logspace(-4,5,6000)'; w0=awr(s,[]); W=logspace(log10(w0(1))-1,log10(w0(end))+(s.Ts==0),6000)'; if s.Ts, W=W(W<pi/s.Ts); end, H=freqresp(s,W); m=abs(H); p=unwrap(angle(H))*180/pi; k0=round((p(1)-angle(H(1))*180/pi)/360); if p(1)>1e-6&&m(1)>1, p=p-360; end, Gm=Inf; Wg=NaN; Pm=Inf; Wp=NaN;
i=find((p(1:end-1)+180).*(p(2:end)+180)<0); if ~isempty(i), g=zeros(size(i)); for q=1:numel(i), a=i(q); t=(-180-p(a))/(p(a+1)-p(a)); g(q)=exp(log(m(a))*(1-t)+log(m(a+1))*t); end, [~,b]=min(abs(log(g))); Gm=1/g(b); a=i(b); t=(-180-p(a))/(p(a+1)-p(a)); Wg=exp(log(W(a))*(1-t)+log(W(a+1))*t); end
i=find((m(1:end-1)-1).*(m(2:end)-1)<0); if ~isempty(i), c=zeros(size(i)); ww=c; for q=1:numel(i), a=i(q); t=-log(m(a))/log(m(a+1)/m(a)); c(q)=180+p(a)*(1-t)+p(a+1)*t; ww(q)=exp(log(W(a))*(1-t)+log(W(a+1))*t); end, [~,b]=min(abs(c)); Pm=c(b); Wp=ww(b); end
if nargout, varargout={Gm,Pm,Wg,Wp}; else, bode(s); subplot(2,1,1); title(sprintf('Kazanç payı = %.3g dB (%.3g rad/s), Faz payı = %.3g° (%.3g rad/s)',20*log10(Gm),Wg,Pm,Wp)); varargout={}; end
end
function b = bandwidth(s)
W=awr(s,[]); W=logspace(log10(W(1)),log10(W(end)),4000)'; m=abs(freqresp(s,W)); g=abs(dcgain(s))/sqrt(2); i=find(m<g,1); if isempty(i), b=Inf; elseif i==1, b=W(1); else, b=interp1(m([i-1 i]),W([i-1 i]),g); end
end
function t = atf(s)
p=pole(s); if s.Ts, p=log(p)/s.Ts; end, r=-real(p); r=r(r>1e-6); if isempty(r), t=10; else, t=7/min(r); end, w=max(abs(imag(p))); if any(abs(real(p))<=1e-6), t=max(t,10); end
end
function [y,t,x] = lsim(s,u,t,x0)
S=ss(s); n=size(S.A,1); if size(u,1)~=numel(t), u=u.'; end, if nargin<4, x0=zeros(n,1); end, N=numel(t); t=t(:); x=zeros(N,n); xk=x0(:); dt=t(2)-t(1); m=size(S.B,2);
if S.Ts, Ad=S.A; B0=S.B; B1=zeros(size(S.B)); else, M=expm([S.A*dt S.B*dt zeros(n,m);zeros(m,n+m) eye(m);zeros(m,n+2*m)]); Ad=M(1:n,1:n); B1=M(1:n,n+m+1:end); B0=M(1:n,n+1:n+m)-B1; end
for k=1:N, x(k,:)=xk.'; if k<N, xk=Ad*xk+B0*u(k,:).'+B1*u(k+1,:).'; end, end, y=x*S.C.'+u*S.D.'; if nargout==0, plot(t,u,'Color',[.6 .6 .6]); hold on; plot(t,y); hold off; grid on; xlabel('Zaman (s)'); title('Doğrusal benzetim'); clear y t x, end
end
function varargout = step(varargin)
S={}; t=[]; for i=1:nargin, if isobject(varargin{i}), S{end+1}=varargin{i}; elseif ~ischar(varargin{i}), t=varargin{i}; end, end
if isempty(t), t=max(cellfun(@atf,S)); end, if isscalar(t), T=t; if S{1}.Ts, t=(0:S{1}.Ts:T)'; else, t=linspace(0,T,500)'; end, end
if nargout, [y,t,x]=lsim(S{1},ones(numel(t),1),t); varargout={y,t,x}; return, end, for i=1:numel(S), y=lsim(S{i},ones(numel(t),1),t); if S{i}.Ts, stairs(t,y); else, plot(t,y); end, hold on; end, hold off; grid on; xlabel('Zaman (s)'); ylabel('Genlik'); title('Basamak yanıtı'); varargout={};
end
function varargout = impulse(s,t)
if nargin<2, t=atf(s); end, if isscalar(t), if s.Ts, t=(0:s.Ts:t)'; else, t=linspace(0,t,500)'; end, end, S=ss(s); y=zeros(numel(t),1); if S.Ts, x=S.B/S.Ts; y(1)=S.D/S.Ts; for k=2:numel(t), y(k)=S.C*x; x=S.A*x; end, else, x=S.B; E=expm(S.A*(t(2)-t(1))); for k=1:numel(t), y(k)=S.C*x; x=E*x; end, end
if nargout, varargout={y,t}; else, plot(t,y); grid on; xlabel('Zaman (s)'); ylabel('Genlik'); title('Dürtü yanıtı'); varargout={}; end
end
function varargout = initial(s,x0,t)
if nargin<3, t=linspace(0,atf(s),500)'; end, [y,t,x]=lsim(s,zeros(numel(t),size(s.B,2)),t,x0); if nargout, varargout={y,t,x}; else, plot(t,y); grid on; xlabel('Zaman (s)'); varargout={}; end
end
function o = stepinfo(s,t,yf,varargin)
if isobject(s), q=atf(s); [y,t]=step(s,linspace(0,1.5*q,6000)'); yf=dcgain(s); else, y=s(:); if nargin<2, t=(1:numel(y))'; end, t=t(:); if nargin<3||ischar(yf), yf=y(end); end, end
z=y/yf; f=@(l)fcx(t,z,l); o.RiseTime=f(0.9)-f(0.1); i=find(abs(z-1)>0.02,1,'last'); if isempty(i), st=t(1); elseif i==numel(z), st=NaN; else, l=1+0.02*sign(z(i)-1); st=t(i)+(l-z(i))/(z(i+1)-z(i))*(t(i+1)-t(i)); end, o.TransientTime=st; o.SettlingTime=st; k=t>=f(0.9); o.SettlingMin=min(y(k)); o.SettlingMax=max(y(k)); o.Overshoot=max(0,100*(max(z)-1)); o.Undershoot=max(0,-100*min(z)); [o.Peak,j]=max(abs(y)); o.PeakTime=t(j);
end
function x = fcx(t,z,l)
i=find(z>=l,1); if isempty(i), x=NaN; elseif i==1, x=t(1); else, x=t(i-1)+(l-z(i-1))/(z(i)-z(i-1))*(t(i)-t(i-1)); end
end
function C = ctrb(A,B)
if isobject(A), B=A.B; A=A.A; end, C=B; for k=2:size(A,1), C=[C A*C(:,end-size(B,2)+1:end)]; end
end
function O = obsv(A,C)
if isobject(A), C=A.C; A=A.A; end, O=ctrb(A.',C.').';
end
function W = gram(s,t)
if t=='c', Q=s.B*s.B'; A=s.A; else, Q=s.C'*s.C; A=s.A'; end, if s.Ts, W=dlyap(A,Q); else, W=lyap(A,Q); end
end
function [X,L,G] = care(A,B,Q,R,varargin)
if nargin<4, R=eye(size(B,2)); end, n=size(A,1); [V,D]=eig([A -B*(R\B');-Q -A']); i=real(diag(D))<0; if sum(i)~=n, error('care: kararlılaştırıcı çözüm yok.'); end, V=V(:,i); X=real(V(n+1:end,:)/V(1:n,:)); X=(X+X')/2; G=R\(B'*X); L=eig(A-B*G);
end
function [X,L,G] = dare(A,B,Q,R,varargin)
if nargin<4, R=eye(size(B,2)); end, X=Q; Ak=A; Gk=B*(R\B'); I=eye(size(A)); for k=1:100, W=I+Gk*X; V=W\Ak; Xn=X+Ak'*X*V; Gk=Gk+Ak*(W\Gk)*Ak'; Ak=Ak*V; if norm(Xn-X,1)<=1e-14*norm(Xn,1), X=Xn; break, end, X=Xn; end, X=(X+X')/2; G=(R+B'*X*B)\(B'*X*A); L=eig(A-B*G);
end
function [K,S,P] = lqr(A,B,Q,R,varargin)
if isobject(A), s=A; if nargin>3, end, if nargin<3, R=eye(size(s.B,2)); Q=B; else, R=Q; Q=B; end, if s.Ts, [S,P,K]=dare(s.A,s.B,Q,R); else, [S,P,K]=care(s.A,s.B,Q,R); end, return, end, if nargin<4, R=eye(size(B,2)); end, [S,P,K]=care(A,B,Q,R);
end
function [K,S,P] = dlqr(A,B,Q,R)
[S,P,K]=dare(A,B,Q,R);
end
function [L,P,E] = lqe(A,G,C,Q,R)
[P,E,K]=care(A',C',G*Q*G',R); L=K';
end
function K = acker(A,B,p)
n=size(A,1); K=[zeros(1,n-1) 1]*(ctrb(A,B)\polyvalm(real(poly(p)),A));
end
function K = place(A,B,p)
if size(B,2)>1, error('place: yalnız tek girişli sistemler desteklenir.'); end, K=acker(A,B,p);
end
function C = pid(kp,ki,kd,tf_,varargin)
if nargin<2, ki=0; end, if nargin<3, kd=0; end, if nargin<4, tf_=0; end, C=tf(kp); if ki, C=C+tf(ki,[1 0]); end, if kd, C=C+tf([kd 0],[tf_ 1]); end
end
`;
  /* ---- kayıt ---- */
  const cache = {}, where = {}, CL = {tf: 1, ss: 1};
  const names = src => [...src.matchAll(/^function\s+(?:(?:\[[^\]]*\]|\w+)\s*=\s*)?(\w+)/gm)].map(m => m[1]);
  function group(g) {
    if (cache[g]) return cache[g]; let src = LIB[g]; const cl = [];
    if (g === 'ctrl') { let i; while ((i = src.search(/^classdef /m)) >= 0) { const j = src.indexOf('\nend\n', i) + 5; cl.push(src.slice(i, j)); src = src.slice(0, i) + src.slice(j); } }
    const ast = ML.parse(src), map = new Map(ast.funcs.map(f => [f.name, f])); for (const f of ast.funcs) { ML.prepFn(f, 'mlib', map, null); f.lib = true; } return cache[g] = {map, cl};
  }
  const ensure = (it, g) => { const G = group(g); if (G.cl.length && !it.classes.has('tf')) for (const c of G.cl) { const n = /classdef (\w+)/.exec(c)[1]; it.load(c, n + '.m'); const k = it.classes.get(n); if (k) { k.lib = true; for (const m of k.methods ? k.methods.values() : []) if (m.f) m.f.lib = true; else if (m.fn) m.fn.lib = true; } } return G; };
  const seen = new Set(); ML.libNames = [];
  for (const g in LIB) for (const n of names(LIB[g])) {
    where[n] = g; if (/^(cr2|gl|rkode|odi|bfgs|ngr|fmc[IEP]|smpx|spiv|invc|dnm|asc1|scv|iird|ordw|trst|awr|atf|fcx|norm_|two|pad|ps|numden|disp|plus|minus|times|mtimes|mrdivide|rdivide|power|mpower|uminus|inv|tf|ss|tfdata|ssdata|div)$/.test(n) || seen.has(n)) continue; seen.add(n);
    const old = B[n]; if (old && !(old.toString().length < 220 && /desteklenmiyor/.test(old.toString())) && !/^(freqz|rcond|sgolay|isstable|blackmanharris|nuttallwin)$/.test(n)) continue;
    if (n === 'zero' || n === 'step' || n === 'filt' || n === 'random') { /* sık kullanılan adlar: yalnız kullanıcı değişkeni yoksa çağrılır */ }
    B[n] = function (a, no) { const f = ensure(this, g).map.get(n); return this.callUser(f, a, no, null); }; B[n].lib = g; ML.libNames.push(n);
  }
  for (const n of Object.keys(CL)) B[n] = function (a) { ensure(this, 'ctrl'); return [ML.construct(this, this.classes.get(n), a)]; };
  ML.libSource = n => { const g = where[n]; if (!g) return null; const s = LIB[g], i = s.search(new RegExp('^function\\s+(?:(?:\\[[^\\]]*\\]|\\w+)\\s*=\\s*)?' + n + '\\b', 'm')); if (i < 0) return null; const j = s.slice(i + 8).search(/^function |^classdef /m); return s.slice(i, j < 0 ? undefined : i + 8 + j).trim(); };
})(MLAB);
