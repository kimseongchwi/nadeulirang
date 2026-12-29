# 수집을 한 번 돌린다. 먼저 .\scripts\db.ps1 start 로 DB를 켠다.
#
#   .\scripts\collect.ps1                      TourAPI 목록만 끝까지(약 275회 호출, 5분쯤)
#   .\scripts\collect.ps1 -ListPages 1 -DetailItems 3   TourAPI 목록은 범위마다 1쪽, 상세는 3건(시험용)
#   .\scripts\collect.ps1 -ListPages 0 -DetailItems 100 TourAPI 목록 없이 상세만 100건(대상마다 4회 호출)
#   .\scripts\collect.ps1 -Hidden              TourAPI가 비표출(showflag=0)로 돌린 대상을 찾아 숨긴다(약 145회 호출). 목록·상세는 받지 않는다
#   .\scripts\collect.ps1 -Source museum       전국박물관미술관정보표준데이터를 끝까지(약 54회 호출, 1분쯤)
#   .\scripts\collect.ps1 -Source museum -ListPages 1   박물관 표준데이터 1쪽만(시험용)
#   .\scripts\collect.ps1 -Source festival     전국문화축제표준데이터를 끝까지(약 70회 호출, 1분 반쯤). 끝난 회차는 담지 않는다
#
#   .\scripts\collect.ps1 -Source culture -DetailItems 200   한눈에보는문화정보: 전시 목록을 끝까지 받고 상세는 200건까지(대상마다 1회 호출)
#
#   .\scripts\collect.ps1 -Source exhibition   전시정보(통합): 최근 1,000행을 받아 끝나지 않은 전시를 담는다(20회 호출, 키는 CULTURE_GO_KR_SERVICE_KEY)
#
#   .\scripts\collect.ps1 -Source places      원천을 부르지 않고 목록 카드 값(place)만 다시 만든다
#
# 24시간 상한(-DailyLimit)을 넘기지 않는다. 기본은 TourAPI·한눈에보는문화정보 800회, 표준데이터는 원천마다 8,000회다.
# 키는 저장소 루트의 .env(DATA_GO_KR_SERVICE_KEY)에서 읽는다.
param(
    [ValidateSet('tourapi', 'museum', 'festival', 'culture', 'exhibition', 'places')]
    [string]$Source = 'tourapi',
    [int]$ListPages = 1000,
    [int]$DetailItems = 0,       # TourAPI와 한눈에보는문화정보에 쓴다. 표준데이터는 목록이 전부다
    [int]$DailyLimit = 0,        # 0이면 원천의 기본 상한
    [switch]$Force,
    [switch]$Reprocess,  # 원천을 부르지 않고, 저장해 둔 원문으로 가공한 값만 다시 만든다(가공 규칙을 고친 뒤)
    [switch]$Hidden       # TourAPI만. 비표출 대상을 찾아 숨긴다
)

if ($DailyLimit -le 0) {
    $DailyLimit = if ($Source -in 'tourapi', 'culture') { 800 } elseif ($Source -eq 'exhibition') { 300 } else { 8000 }
}

$arguments = "--collect.run=$Source --collect.list-pages=$ListPages --collect.detail-items=$DetailItems " +
    "--collect.daily-limit=$DailyLimit --collect.force=$($Force.IsPresent.ToString().ToLower()) " +
    "--collect.reprocess=$($Reprocess.IsPresent.ToString().ToLower()) " +
    "--collect.hidden=$($Hidden.IsPresent.ToString().ToLower()) " +
    "--spring.main.web-application-type=none"   # 웹 서버(8080)는 띄우지 않는다

Push-Location (Join-Path $PSScriptRoot '..\server')
try {
    & .\mvnw.cmd -q spring-boot:run "-Dspring-boot.run.arguments=$arguments"
}
finally {
    Pop-Location
}
