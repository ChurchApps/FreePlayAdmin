import * as React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useCookies } from "react-cookie";
import { Box } from "@mui/material";
import { LoginPage } from "@churchapps/apphelper/login";
import UserContext from "./UserContext";
import { useThemeMode } from "./ThemeContext";

export const Login: React.FC = () => {
  const [errors] = React.useState<string[]>([]);
  const location = useLocation();
  const navigate = useNavigate();
  const context = React.useContext(UserContext);
  const [cookies] = useCookies(["jwt"]);
  const { setForceLight } = useThemeMode();

  React.useEffect(() => {
    setForceLight(true);
    return () => setForceLight(false);
  }, [setForceLight]);

  const search = new URLSearchParams(window.location.search);
  const fromLocation = location.state?.from;
  const fromUrl = fromLocation ? fromLocation.pathname + (fromLocation.search || "") : null;
  const returnUrl = search.get("returnUrl") || fromUrl || "/screens";

  // Sign-in links carry the token in the hash (#jwt=), which LoginPage reads and clears.
  // A token in the query string would stay in history and logs and could sign a visitor into someone else's account.
  const jwt = cookies.jwt || "";
  const auth = search.get("auth") || "";

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (!params.has("jwt")) return;
    params.delete("jwt");
    window.history.replaceState(window.history.state, "", window.location.pathname + (params.toString() ? "?" + params.toString() : "") + window.location.hash);
  }, []);

  return (
    <Box id="login-page" sx={{ display: "flex", minHeight: "100vh", bgcolor: "background.default" }}>
      <Box sx={{ mx: "auto" }}>
        <LoginPage
          auth={auth}
          context={context!}
          jwt={jwt}
          appName="FreePlay"
          appUrl={window.location.href}
          callbackErrors={errors}
          returnUrl={returnUrl}
          handleRedirect={(url: string) => navigate(url)}
        />
      </Box>
    </Box>
  );
};
