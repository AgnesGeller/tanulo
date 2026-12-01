param([ValidateSet('adam','agi','attila','bendeguz','gabor','gyula','mark','tamas','zoltan')][string[]]$LoginName)

# Csak a Tanuló kilenc saját fiókját kezeli. Nem generál PIN-t.
# A service_role kulcs és a tulajdonos PIN-jei csak a folyamat memóriájában szerepelnek.
$ErrorActionPreference = 'Stop'
$projectRef = 'wojgdfojupnfldrmqaht'
$apiRoot = "https://$projectRef.supabase.co"
$names = [ordered]@{
  adam='Ádám'; agi='Ági'; attila='Attila'; bendeguz='Bendegúz';
  gabor='Gábor'; gyula='Gyula'; mark='Márk'; tamas='Tamás'; zoltan='Zoltán'
}
if (-not $LoginName) { $LoginName = @($names.Keys) }

function Read-SecretText([string]$Prompt) {
  $secure = Read-Host $Prompt -AsSecureString
  $buffer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($buffer) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($buffer); $secure.Dispose() }
}
function Invoke-TanuloAdmin([string]$Action, [string]$Name, [string]$UserId) {
  $payload = @{p_action=$Action; p_login_name=$Name; p_user_id=$(if ($UserId) { $UserId } else { $null })} | ConvertTo-Json -Compress
  return Invoke-RestMethod -Uri "$apiRoot/rest/v1/rpc/tanulo_account_admin" -Method Post -Headers $adminHeaders -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($payload)) -TimeoutSec 25
}

Write-Host 'Tanuló – a tulajdonos által megadott saját PIN-ek beállítása'
Write-Host 'A bevitel rejtett. A kódok és a kulcs nem kerülnek fájlba vagy GitHubra.'
Write-Host 'A már aktív Tanuló-fiókok PIN-kódját ez az eszköz nem módosítja.'
$adminKey = Read-SecretText 'A Kassza projekt Supabase service_role kulcsa (nem a publikus kulcs)'
try {
  # A projekthez tartozó hagyományos admin-kulcsot ellenőrizzük, kiírás nélkül.
  $parts = $adminKey.Split('.')
  if ($parts.Length -ne 3) { throw 'Ehhez a beállítóhoz a projekt service_role JWT-kulcsa szükséges.' }
  $encoded = $parts[1].Replace('-','+').Replace('_','/')
  while ($encoded.Length % 4) { $encoded += '=' }
  $claims = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($encoded)) | ConvertFrom-Json
  if ($claims.role -ne 'service_role' -or $claims.ref -ne $projectRef) { throw 'Nem a megadott projekt service_role kulcsát adtad meg.' }
  $adminHeaders = @{apikey=$adminKey; Authorization="Bearer $adminKey"}

  foreach ($slug in $LoginName) {
    $displayName = $names[$slug]
    try { $state = Invoke-TanuloAdmin 'status' $slug $null }
    catch { Write-Host "$displayName – az állapot nem kérhető le. Ellenőrizd a kulcsot és az own-login.sql telepítését."; continue }
    if ($state.active) { Write-Host "$displayName – már aktív, a PIN-je változatlan."; continue }
    if ($state.user_id -and $state.has_pin) {
      try { $activated = Invoke-TanuloAdmin 'activate' $slug $state.user_id; Write-Host "$displayName – aktiválva, a korábban megadott saját PIN változatlan." }
      catch { Write-Host "$displayName – az aktiválás nem sikerült. A PIN nem változott." }
      continue
    }
    if ($state.user_id) { Write-Host "$displayName – a saját fiók létezik, de a PIN beállítása hiányos. Ellenőrizd a Supabase Authentication felületén. Automatikus kódot nem állítottunk be."; continue }

    $pin = Read-SecretText "$displayName saját Tanuló-PIN-je (legalább 6 számjegy; üresen kihagyható)"
    if (-not $pin) { Write-Host "$displayName – kihagyva, inaktív marad."; continue }
    if ($pin -notmatch '^[0-9]{6,64}$') { Write-Host "$displayName – a PIN legalább 6 számjegyből álljon. Nem mentettünk semmit."; $pin=$null; continue }
    $confirmation = Read-SecretText "$displayName PIN-je még egyszer"
    if ($pin -cne $confirmation) { Write-Host "$displayName – a két bevitel eltér. Nem mentettünk semmit."; $pin=$null; $confirmation=$null; continue }
    $email = "$slug@tanulo.diszkertek.hu"
    $body = @{email=$email; password=$pin; email_confirm=$true; app_metadata=@{tanulo_managed=$true}; user_metadata=@{display_name=$displayName}} | ConvertTo-Json -Depth 4 -Compress
    try {
      $created = Invoke-RestMethod -Uri "$apiRoot/auth/v1/admin/users" -Method Post -Headers $adminHeaders -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($body)) -TimeoutSec 25
      if ($created.email -ne $email -or -not $created.id) { throw 'Eltérő fiókválasz.' }
      $activated = Invoke-TanuloAdmin 'activate' $slug $created.id
      if (-not $activated.active) { throw 'Az aktiválás nem sikerült.' }
      Write-Host "$displayName – saját Tanuló-fiók létrehozva és aktiválva."
    } catch {
      # Nem írjuk ki a teljes HTTP-hibát vagy a kérés törzsét, mert PIN-t tartalmazhatnak.
      Write-Host "$displayName – a létrehozás vagy aktiválás nem sikerült. Ellenőrizd a Supabase felületén, mielőtt újra próbálod. Meglévő jelszót nem írtunk át."
    } finally { $pin=$null; $confirmation=$null; $body=$null; $created=$null }
  }
} finally {
  $adminKey=$null; $adminHeaders=$null; $claims=$null; $parts=$null; $encoded=$null
}
