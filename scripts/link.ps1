# TourAPI의 대상과 표준데이터의 대상 가운데 같은 곳을 잇는다. 원천은 부르지 않는다. 먼저 .\scripts\db.ps1 start 로 DB를 켠다.
#
#   .\scripts\link.ps1 candidates                    박물관: 아직 검토하지 않은 후보를 .local\links\museum-candidates.tsv 로 내놓는다
#   .\scripts\link.ps1 apply                         박물관: 검토 파일(server\src\main\resources\links\museum.tsv)의 '같음'만 묶는다
#   .\scripts\link.ps1 candidates -Target festival   축제·행사: 후보를 .local\links\festival-candidates.tsv 로 내놓는다
#   .\scripts\link.ps1 apply -Target festival        축제·행사: 검토 파일(links\festival.tsv)의 '같음'만 묶는다
#   -Target exhibition 은 전시다(한눈에보는문화정보와 TourAPI 전시, 검토 파일 links\exhibition.tsv)
#
# 후보 파일의 줄을 검토 파일로 옮기고 첫 칸에 같음 또는 다름을 적는다. 자동으로 묶는 것은 없다.
param(
    [Parameter(Mandatory = $true, Position = 0)]
    [ValidateSet('candidates', 'apply')]
    [string]$Command,
    [ValidateSet('museum', 'festival', 'exhibition')]
    [string]$Target = 'museum'
)

$arguments = "--collect.run=link-$Command --collect.link-target=$Target --spring.main.web-application-type=none"

Push-Location (Join-Path $PSScriptRoot '..\server')
try {
    & .\mvnw.cmd -q spring-boot:run "-Dspring-boot.run.arguments=$arguments"
}
finally {
    Pop-Location
}
