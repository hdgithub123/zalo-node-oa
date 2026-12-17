# Huong Dan Cai Dat Va Dung OAuth Token Store Cho Zalo OA

Tai lieu nay huong dan cai package `n8n-nodes-zalo-oa-integration` vao n8n va dung co che tu lay `access_token`, tu refresh token.

## 1. Cai Package Vao n8n

File package da tao:

```text
D:\ALLCODE\n8n\zalo-node-oa\n8n-nodes-zalo-oa-integration-0.5.20.tgz
```

Neu cai trong Docker, copy file `.tgz` vao container hoac mount thu muc chua file vao container n8n.

Vi du cai trong container:

```bash
npm install /home/node/.n8n/custom/n8n-nodes-zalo-oa-integration-0.5.20.tgz
```

Sau khi cai xong, restart n8n.

Neu truoc do da cai ban cu, nen go ban cu truoc khi cai ban `0.5.20` de tranh n8n load cache node cu.

## 2. Credential Zalo OA API

Vao n8n, tao credential `Zalo OA API`.

Dien cac truong:

- `App ID`: App ID tren Zalo Developer.
- `Secret Key`: Secret key cua app.
- `Use OAuth Token Store`: bat len.
- `Account ID`: dat mot ma rieng cho OA, vi du `main-oa`, `shop-oa`, `zalo-oa-001`.
- `Token Database Path`: co the de trong.

Neu `Token Database Path` de trong, node se tao file SQLite mac dinh:

```text
zalo-oauth-tokens.sqlite
```

File nay nam trong working directory cua process n8n. Neu dung Docker, nen dat path vao mot thu muc duoc mount persistent, vi du:

```text
/home/node/.n8n/zalo-oauth-tokens.sqlite
```

## 3. Tao Authorization URL

Them node `Zalo OAuth`.

Chon operation:

```text
Generate Authorization URL
```

Dien:

- `Account ID`: phai giong voi credential, vi du `main-oa`.
- `OAuth Redirect URI`: redirect URI da khai bao tren Zalo Developer.
- `Code Challenge`: code challenge PKCE.
- `State`: co the de trong, node se dung `Account ID`.

Chay node, lay gia tri:

```text
authorizationUrl
```

Mo URL do tren trinh duyet, dang nhap va cap quyen OA. Sau khi Zalo redirect ve `OAuth Redirect URI`, lay `code` tren URL redirect.

## 4. Doi Authorization Code Thanh Token

Them node `Zalo OAuth` tiep theo hoac doi operation node cu thanh:

```text
Exchange Authorization Code
```

Dien:

- `Account ID`: giong credential, vi du `main-oa`.
- `OAuth Redirect URI`: redirect URI da dung o buoc tao URL.
- `Authorization Code`: code lay duoc tu redirect URL.
- `Code Verifier`: code verifier tuong ung voi `Code Challenge`.
- `OA ID`: tuy chon.

Chay node. Neu thanh cong, node se luu:

- `access_token`
- `refresh_token`
- thoi diem het han access token
- thoi diem het han refresh token

vao SQLite token store.

## 5. Dung Node Zalo OA Tu Dong Lay Token

Sau khi token da duoc luu, dung node `Zalo OA` nhu binh thuong.

Node `Zalo OA` se:

1. Doc credential `Zalo OA API`.
2. Thay `Use OAuth Token Store` dang bat.
3. Lay `Account ID`.
4. Tim token trong SQLite.
5. Neu access token con han, dung token hien tai.
6. Neu access token sap het han hoac da het han, tu goi Zalo OAuth refresh token.
7. Luu access token va refresh token moi vao SQLite.
8. Goi API Zalo OA bang access token moi nhat.

Ban khong can nhap access token thu cong nua khi da bat `Use OAuth Token Store`.

## 6. Refresh Token Thu Cong

Neu muon chu dong refresh token, dung node:

```text
Zalo OA Token Manager
```

Chon operation:

```text
Refresh Access Token
```

Dien:

- `Account ID`: chon account dang luu token trong danh sach, vi du `main-oa`.
- `Refresh Before Expiry`: mac dinh `5`.
- `Refresh Before Unit`: `Minutes`, `Hours`, hoac `Days`.
- `Force Refresh`: bat len neu muon ep refresh ngay ca khi access token van con han.

Output se co:

- `success`
- `accountId`
- `refreshed`
- `expiresAt`

## 7. Xem Danh Sach Token Da Luu

Dung node:

```text
Zalo OA Token Manager
```

Chon operation:

```text
List Stored Tokens
```

Node se tra ve danh sach token record dang co trong SQLite token store. Output chi hien thong tin dinh danh va thoi diem het han, khong tra ve `access_token`, `refresh_token`, hay `secret_key`.

## 8. Xoa Token Da Luu

Dung node:

```text
Zalo OA Token Manager
```

Chon operation:

```text
Delete Stored Token
```

O `Tokens to Delete`, chon mot hoac nhieu `Account ID` can xoa. Day la multi-select, co the chon nhieu dong cung luc.

Luu y: xoa token trong SQLite khong xoa credential n8n. Neu credential van bat `Use OAuth Token Store` nhung token da bi xoa, node `Zalo OA` se bao loi khong tim thay token cho `Account ID` do.

## 9. Luu Token Thu Cong

Neu da co san access token va refresh token, co the dung node `Zalo OA Token Manager` voi operation:

```text
Save Tokens Manually
```

Dien:

- `Account ID`
- `Access Token`
- `Refresh Token`
- `Access Token Expires In Hours`
- `Refresh Token Expires In Days`
- `OA ID` neu co

Sau do node `Zalo OA` van co the tu dung va refresh token tu token store.

## 10. Loi Thuong Gap

### Cannot find module '../helpers'

Loi nay xay ra o ban package `0.5.15` vi file `dist/nodes/helpers.js` chua duoc dua vao `.tgz`.

Dung file moi:

```text
n8n-nodes-zalo-oa-integration-0.5.20.tgz
```

### No Zalo token found for account ID

Nguyen nhan:

- Chua chay `Zalo OAuth > Exchange Authorization Code`.
- `Account ID` trong credential khac voi `Account ID` luc luu token.
- `Token Database Path` khac nhau giua luc luu token va luc dung node `Zalo OA`.

Kiem tra lai `Account ID` va `Token Database Path`.

### Zalo refresh token has expired

Refresh token da het han. Can cap quyen lai tu dau:

1. `Zalo OAuth > Generate Authorization URL`
2. Mo URL va cap quyen.
3. Lay authorization code.
4. `Zalo OAuth > Exchange Authorization Code`

### Unable to open token database

Thuong do n8n khong co quyen ghi vao duong dan SQLite.

Neu dung Docker, dat `Token Database Path` vao thu muc persistent va co quyen ghi, vi du:

```text
/home/node/.n8n/zalo-oauth-tokens.sqlite
```

## 11. Workflow Mau

Workflow thiet lap lan dau:

```text
Manual Trigger
  -> Zalo OAuth: Generate Authorization URL
```

Sau khi lay code:

```text
Manual Trigger
  -> Zalo OAuth: Exchange Authorization Code
```

Workflow su dung hang ngay:

```text
Trigger bat ky
  -> Zalo OA: sendTextMessage / uploadImage / getFollowerInfo / ...
```

Workflow refresh chu dong neu can:

```text
Schedule Trigger
  -> Zalo OA Token Manager: Refresh Access Token
```
