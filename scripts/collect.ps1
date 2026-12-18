# TourAPI 수집을 한 번 돌린다. 먼저 .\scripts\db.ps1 start 로 DB를 켠다.
#
#   .\scripts\collect.ps1                      목록만 끝까지(약 275회 호출, 5분쯤)
#   .\scripts\collect.ps1 -ListPages 1 -DetailItems 3   목록은 범위마다 1쪽, 상세는 3건(시험용)
#   .\scripts\collect.ps1 -ListPages 0 -DetailItems 100 목록 없이 상세만 100건(대상마다 4회 호출)
#
# 24시간에 800회(-DailyLimit)를 넘기지 않는다. 키는 저장소 루트의 .env(DATA_GO_KR_SERVICE_KEY)에서 읽는다.
param(
    [int]$ListPages = 1000,
    [int]$DetailItems = 0,
    [int]$DailyLimit = 800,
    [switch]$Force,
    [switch]$Reprocess   # 원천을 부르지 않고, 저장해 둔 원문으로 가공한 값만 다시 만든다(가공 규칙을 고친 뒤)
)

$arguments = "--collect.run=tourapi --collect.list-pages=$ListPages --collect.detail-items=$DetailItems " +
    "--collect.daily-limit=$DailyLimit --collect.force=$($Force.IsPresent.ToString().ToLower()) " +
    "--collect.reprocess=$($Reprocess.IsPresent.ToString().ToLower()) " +
    "--spring.main.web-application-type=none"   # 웹 서버(8080)는 띄우지 않는다

Push-Location (Join-Path $PSScriptRoot '..\server')
try {
    & .\mvnw.cmd -q spring-boot:run "-Dspring-boot.run.arguments=$arguments"
}
finally {
    Pop-Location
}
