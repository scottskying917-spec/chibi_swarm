/** Files that hold passwords or keys, as far as what they are called tells: what is in those is not put on the screen, where others may see it. */

const FILES =
  /^(?:\.env.*|.*\.(?:env|pem|key|pfx|p12|p8|jks|keystore|kdbx?|ppk|ovpn)|id_(?:rsa|dsa|ecdsa|ed25519).*|\.?credentials?.*|auth\.json|.*oauth[._-]?(?:creds?|tokens?).*|secrets?(?:[._-].*)?|.*[._-](?:secrets?|credentials?)\.\w+|client_secret.*|service[-_]?account.*\.json|passwords?\.\w+|.*(?:密碼|密码|パスワード)\.\w+|[._]netrc|\.(?:npmrc|pypirc|pgpass|git-credentials|htpasswd|dockercfg))$/i;
/** Everything in these is for programs that sign in somewhere, or tells where the project is kept and as whom. */
const FOLDERS = /^\.(?:ssh|aws|azure|gnupg|kube|docker|git)$/i;

/** Whether a file is one of those, by its path from the project's folder. */
export function holdsSecrets(path: string): boolean {
  const names = path.split(/[\\/]/);
  return FILES.test(names.at(-1)!) || names.slice(0, -1).some((name) => FOLDERS.test(name));
}
