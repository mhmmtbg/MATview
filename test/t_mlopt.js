const ML=require('./ml_load.js')([1,2,3,4,5,6,7,8,9,10,11].map(i=>'mlab'+i+'.js'));
const T=`diag([1 2],1) | [0 1 0;0 0 2;0 0 0]
diag([1 2],-1) | [0 0 0;1 0 0;0 2 0]
diag([1 2;3 4],1) | 2
triu(magic(3),1) | [0 1 6;0 0 7;0 0 0]
tril(magic(3),-1) | [0 0 0;3 0 0;4 9 0]
triu(magic(3),-1) | [8 1 6;3 5 7;0 9 2]
max([1 5;7 2],[],2) | [5;7]
max([1 5;7 2],[],'all') | 7
max([1 NaN 3]) | 3
max([1 NaN 3],[],'includenan') | NaN
min([4 2;1 9],[],1) | [1 2]
max([1 5],3) | [3 5]
sum([1 2;3 4],2) | [3;7]
sum([1 2;3 4],'all') | 10
sum([1 NaN 2],'omitnan') | 3
mean([1 2;3 4],2) | [1.5;3.5]
mean([1 NaN 3],'omitnan') | 2
mean([1 2;3 4],'all') | 2.5
median([3 1 2;6 5 4],2) | [2;5]
median([1 NaN 3],'omitnan') | 2
std([1 2 3 4],1) | sqrt(1.25)
std([1 2;3 5],0,2) | [sqrt(.5);sqrt(2)]
var([1 2 3 4],1) | 1.25
var([1 2;3 5],0,2) | [.5;2]
var([1 2 3],[1 2 1]) | .5
mode([1 1 2;3 3 4],2) | [1;3]
any([0 0;0 1],2) | [0;1]
all([1 1;0 1],2) | [1;0]
cumsum([1 2;3 4],2) | [1 3;3 7]
cumsum([1 2 3],'reverse') | [6 5 3]
cumprod([1 2;3 4],2) | [1 2;3 12]
cummax([1 3 2 5]) | [1 3 3 5]
diff([1 4 9 16],2) | [2 2]
diff([1 2;4 8],1,2) | [1;4]
sort([3 1 2],'descend') | [3 2 1]
sort([3 1;2 5],2) | [1 3;2 5]
sort([3 1;2 5],2,'descend') | [3 1;5 2]
sort([-3 1 2],'ComparisonMethod','abs') | [1 2 -3]
sort([1 NaN 0]) | [0 1 NaN]
sort([1 NaN 0],'descend') | [NaN 1 0]
sortrows([3 1;1 2;3 0],[1 -2]) | [1 2;3 1;3 0]
sortrows([3 1;1 2;2 0],2) | [2 0;3 1;1 2]
sortrows([3 1;1 2],-1) | [3 1;1 2]
find([0 1 1 1],2) | [2 3]
find([0 1 1 1],1,'last') | 4
round(-2.5) | -3
fix(-2.7) | -2
mod(5,0) | 5
rem(-7,3) | -1
mod(-1,3) | 2
mod(5.5,-2) | -.5
linspace(0,1,3) | [0 .5 1]
logspace(0,2,3) | [1 10 100]
repmat([1 2],2) | [1 2 1 2;1 2 1 2]
repmat([1 2],[2 1]) | [1 2;1 2]
reshape(1:6,[],2) | [1 4;2 5;3 6]
reshape(1:6,2,[]) | [1 3 5;2 4 6]
circshift([1 2;3 4;5 6],1) | [5 6;1 2;3 4]
circshift([1 2 3;4 5 6],1,2) | [3 1 2;6 4 5]
circshift([1 2;3 4],[1 1]) | [4 3;2 1]
flip([1 2;3 4],2) | [2 1;4 3]
fliplr([1 2 3]) | [3 2 1]
rot90([1 2;3 4],2) | [4 3;2 1]
cat(3,1,2) | reshape([1 2],1,1,2)
norm([3 4],1) | 7
norm([3 4],Inf) | 4
norm([1 2;3 4],'fro') | sqrt(30)
interp1([1 2 3],[4 5 6],[0 4]) | [NaN NaN]
interp1([1 2 3],[4 5 6],[0 4],'linear','extrap') | [3 7]
interp1([1 2 3],[4 5 6],[0 4],'linear',0) | [0 0]
interp1([1 2 3],[4 5 9],2.4,'nearest') | 5
interp1([1 2 3],[4 5 9],2.9,'previous') | 5
interp1([1 2 3],[4 5 9],2.1,'next') | 9
interp1([4 5 9],1.5) | 4.5
interp1([1 2 3],[1 2;3 4;5 6],1.5) | [2 3]
polyfit([1 2 3],[2 4 6],1) | [2 0]
histcounts([1 2 2 3],3) | [1 2 1]
histcounts([1 2 2 3],[0 2 4]) | [1 3]
histcounts([1 2 2 3],[0 2 4],'Normalization','probability') | [.25 .75]
accumarray([1;2;1],[10;20;30],[3 1]) | [40;20;0]
accumarray([1;2;1],[10;20;30],[],@max) | [30;20]
accumarray([1 1;2 2;1 1],[1;2;3]) | [4 0;0 2]
trapz([0 2 4],[1 2 3]) | 8
trapz([1 2;3 4],2) | [1.5;3.5]
cumtrapz([1 2 3]) | [0 1.5 4]
movmean(1:5,3) | [1.5 2 3 4 4.5]
movmean(1:5,[1 0]) | [1 1.5 2.5 3.5 4.5]
movmean(1:5,3,'Endpoints','discard') | [2 3 4]
movmax([1 5 2 0 7],3) | [5 5 5 7 7]
prctile(1:5,50) | 3
prctile([1 2;3 4;5 6],50) | [3 4]
quantile(1:4,[.25 .5 .75]) | [1.5 2.5 3.5]
filter(1,[1 -.5],[1 0 0]) | [1 .5 .25]
filter([1 1],1,[1 2;3 4],[],2) | [1 3;3 7]
conv([1 2 3],[1 1],'same') | [3 5 3]
conv([1 2 3],[1 1],'valid') | [3 5]
xcorr([1 2 3],[1 2 3],1) | [8 14 8]
xcorr([1 2 3],1,'coeff') | [8 14 8]/14
fft([1 2 3],4) | fft([1 2 3 0])
fft([1 2;3 4],[],2) | [3 -1;7 -1]
ifft(fft([1 2 3]),'symmetric') | [1 2 3]
fftshift([1 2 3 4;5 6 7 8],2) | [3 4 1 2;7 8 5 6]
hann(4,'periodic') | [0;.5;1;.5]
numel(hamming(5)) | 5
kron([1 2],[1;1]) | [1 2;1 2]
cross([1 0 0],[0 1 0]) | [0 0 1]
dot([1 2;3 4],[1 2;3 4],2) | [5;25]
nnz([1 0 2]) | 2
floor(log2(8)) | 3
nchoosek(5,2) | 10
primes(10) | [2 3 5 7]
isprime([2 4 5]) | [1 0 1]
gcd(12,18) | 6
lcm(4,6) | 12
factorial([3 4]) | [6 24]
cov([1 2 3],[1 2 4]) | [1 1.5;1.5 7/3]
corrcoef([1 2 3],[1 2 3]) | [1 1;1 1]
magic(4) | [16 2 3 13;5 11 10 8;9 7 6 12;4 14 15 1]
magic(6)*ones(6,1) | 111*ones(6,1)
vander([1 2 3]) | [1 1 1;4 2 1;9 3 1]
toeplitz([1 2 3]) | [1 2 3;2 1 2;3 2 1]
hankel([1 2 3]) | [1 2 3;2 3 0;3 0 0]
idivide(int32(7),int32(2)) | 3
idivide(int32(7),int32(2),'ceil') | 4
idivide(int32(7),int32(2),'round') | 4
bitshift(8,-2) | 2
bitand(12,10) | 8
str2double({'1.5','x'}) | [1.5 NaN]
str2num('[1 2 3]') | [1 2 3]
strfind('abcabc','bc') | [2 5]
strcmp({'a','b'},'a') | [1 0]
strncmpi('ABc','abd',2) | 1
double(num2str(pi,4)) | double('3.142')
double(num2str([1 2;3 4])) | double(['1  2';'3  4'])
double(sprintf('%5.2f|%-5d|%+d|%05d|%e|%g|%x|%o|%c|%s|%%',1.234,5,6,7,8.5,0.0001,255,8,'z','ab')) | double(' 1.23|5    |+6|00007|8.500000e+00|0.0001|ff|10|z|ab|%')
double(sprintf('%d,',[1 2 3])) | double('1,2,3,')
double(sprintf('%d',1.5)) | double('1.500000e+00')
double(sprintf('%*d',5,3)) | double('    3')
double(strjoin({'a','b'},'-')) | double('a-b')
double(upper('ab')) | double('AB')
double(strrep('aXbX','X','__')) | double('a__b__')
double(int2str(2.7)) | double('3')
double(dec2bin(5,8)) | double('00000101')
bin2dec('101') | 5
double(dec2hex(255,4)) | double('00FF')
hex2dec('FF') | 255
double(mat2str([1 2;3 4.5])) | double('[1 2;3 4.5]')
double(mat2str([1.23456 2],3)) | double('[1.23 2]')
double(mat2str(logical([1 0]))) | double('[true false]')
ismember(2,[1 2 3]) | 1
ismember({'a','z'},{'a','b'}) | [1 0]
sub2ind([3 4],2,3) | 8
isempty(zeros(0,3)) | 1
numel(1:0) | 0
size(zeros(3,0),2) | 0
sum(zeros(0,3)) | [0 0 0]
prod([]) | 1
max([]) | []
cellfun(@numel,{'ab','c'}) | [2 1]
cellfun('length',{'ab','c'}) | [2 1]
cellfun(@(x,y)x+y,{1,2},{3,4}) | [4 6]
arrayfun(@(x)x^2,[1 2;3 4]) | [1 4;9 16]
cellfun(@(x)error('q'),{1},'ErrorHandler',@(e,x)9) | 9
cell2mat({1 2;3 4}) | [1 2;3 4]
cell2mat({[1 2],[3];[4 5],[6]}) | [1 2 3;4 5 6]
normalize([1 2 3]) | [-1 0 1]
normalize([1 2 3],'range') | [0 .5 1]
rescale([1 2 3]) | [0 .5 1]
rescale([1 2 3],-1,1) | [-1 0 1]
cummin([3 1 2]) | [3 1 1]
bounds([3 1 2]) | 1
range([3 1 2]) | 2
rms([3 4]) | sqrt(12.5)
nthroot(-8,3) | -2
hypot(3,4) | 5
fillmissing([1 NaN 3],'linear') | [1 2 3]
fillmissing([1 NaN 3],'constant',0) | [1 0 3]
fillmissing([1 NaN 3],'previous') | [1 1 3]
isoutlier([1 1 1 1 100]) | [0 0 0 0 1]
detrend([1 2 3]) | [0 0 0]
detrend([1 2 4],0) | [1 2 4]-7/3
filtfilt(1,1,[1 2 3 4 5 6 7]) | 1:7
deconv([1 3 2],[1 1]) | [1 2]
polyder([1 2 3]) | [2 2]
polyint([2 2],1) | [1 2 1]
roots([1 -3 2]) | [2;1]
meshgrid(1:2,1:3) | [1 2;1 2;1 2]
colon(1,3) | [1 2 3]
int8(200)+int8(1) | 127
class(int8(1)+1)=='i' | [1 0 0 0]
uint8(3.5) | 4
5:-1:3 | [5 4 3]
bitxor(5,1) | 4
cellfun(@isempty,{[],1}) | [1 0]
dec2bin(3)-'0' | [1 1]
xor(true,false) | 1
floor([2.5 -2.5]) | [2 -3]
nanmax([1 NaN 2]) | 2
mean([]) | NaN
length(zeros(3,7)) | 7
ndims(ones(2,3,4)) | 3
squeeze(sum(ones(2,3,4),1)) | 2*ones(3,4)
permute(reshape(1:6,1,2,3),[3 2 1]) | [1 2;3 4;5 6]
issorted([1 2 2]) | 1
nnz(isspace('a b c')) | 2
interp2([1 2;3 4],1.5,1.5) | 2.5
cumsum([1 2;3 4],1,'reverse') | [4 6;3 4]
min([1 2;0 4],[],'all') | 0
discretize([1 5 9],[0 4 8 12]) | [1 2 3]
polyval([1 2],[1 2;3 4]) | [3 4;5 6]
triu(ones(2,3)) | [1 1 1;0 1 1]
eye(2,3) | [1 0 0;0 1 0]
sum(int8([100 100])) | 127
mean(int8([100 101])) | 100.5
bitor(uint8(1),uint8(2)) | 3
double(blanks(2)) | [32 32]
double(regexprep('ab12','(\\d)','<$1>')) | double('ab<1><2>')
startsWith({'abc','xb'},'a') | [1 0]
contains('Hello','HELL','IgnoreCase',true) | 1
strcmpi('A','a') | 1
double(strtrim(sprintf('  a \\t'))) | 97
double(fliplr('abc')) | [99 98 97]
double(strcat('a ','b')) | double('ab')
double(strcat({'a '},'b'){1}) | double('a b')`.split('\n').filter(Boolean);
let bad=0;for(const l of T){const k=l.lastIndexOf(' | ');const a=l.slice(0,k),b=l.slice(k+3);const it=new ML.Interp({out(){},ctx:{}});try{it.run(`A__=${a};B__=${b};if ~isequaln(size(A__),size(B__)) || any(abs(double(A__(:))-double(B__(:)))>1e-10 | isnan(double(A__(:)))~=isnan(double(B__(:)))), OK__=0; else, OK__=1; end`);if(!it.base.vars.get('OK__').re[0]){bad++;const v=it.base.vars.get('A__');console.log('✗',l,'→',v.r+'x'+v.c,Array.from(v.re).slice(0,8).join(' '));}}catch(e){bad++;console.log('E',l,'→',e.message.slice(0,140));}}
console.log('mlopt: '+(T.length-bad)+'/'+T.length+(bad?' HATA':' OK'));process.exit(bad?1:0);
