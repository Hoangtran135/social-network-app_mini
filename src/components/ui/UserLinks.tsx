import React from 'react';
import { Link } from 'react-router-dom';

/** Danh sách tên người dùng dạng link, cách nhau bằng dấu phẩy (vd "cùng với A, B"). */
export const UserLinks: React.FC<{ users: { id: string; name: string }[] }> = ({ users }) => (
  <>
    {users.map((user, index) => (
      <React.Fragment key={user.id}>
        {index > 0 && ', '}
        <Link to={`/profile/${user.id}`} className="font-semibold text-blue-600 hover:underline">
          {user.name}
        </Link>
      </React.Fragment>
    ))}
  </>
);
